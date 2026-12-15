alter table public.menu_items
  add column if not exists happy_hour_price numeric(12, 2) check (happy_hour_price is null or happy_hour_price >= 0),
  add column if not exists happy_hour_start time,
  add column if not exists happy_hour_end time;

alter table public.orders
  add column if not exists loyalty_points_redeemed integer not null default 0,
  add column if not exists loyalty_discount numeric(12, 2) not null default 0,
  add column if not exists loyalty_points_earned integer not null default 0;

create table if not exists public.loyalty_accounts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  customer_phone text not null,
  customer_name text,
  points_balance integer not null default 0 check (points_balance >= 0),
  lifetime_points integer not null default 0 check (lifetime_points >= 0),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, customer_phone)
);

alter table public.loyalty_accounts enable row level security;

drop policy if exists "Tenant staff can view loyalty accounts" on public.loyalty_accounts;
create policy "Tenant staff can view loyalty accounts"
  on public.loyalty_accounts
  for select
  to authenticated
  using (
    public.has_tenant_permission(restaurant_id, 'orders.view')
    or public.is_platform_user()
  );

create or replace function public.effective_menu_item_price(
  base_price numeric,
  hh_price numeric,
  hh_start time,
  hh_end time,
  tz text default 'UTC'
)
returns numeric
language plpgsql
stable
as $$
declare
  local_t time;
  active boolean := false;
begin
  if hh_price is null or hh_start is null or hh_end is null then
    return base_price;
  end if;

  local_t := (now() at time zone coalesce(nullif(trim(tz), ''), 'UTC'))::time;

  if hh_start <= hh_end then
    active := local_t >= hh_start and local_t <= hh_end;
  else
    active := local_t >= hh_start or local_t <= hh_end;
  end if;

  if active then
    return hh_price;
  end if;
  return base_price;
end;
$$;

create or replace function public.get_public_loyalty_balance(
  restaurant_slug text,
  customer_phone_input text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rest_id uuid;
  clean_phone text;
  acct public.loyalty_accounts%rowtype;
begin
  clean_phone := regexp_replace(coalesce(customer_phone_input, ''), '\s+', '', 'g');
  if nullif(trim(restaurant_slug), '') is null or length(clean_phone) < 6 then
    return jsonb_build_object('pointsBalance', 0, 'lifetimePoints', 0, 'pointValue', 50);
  end if;

  select id into rest_id
  from public.restaurants
  where public_slug = lower(trim(restaurant_slug))
    and status = 'ACTIVE';

  if not found then
    return jsonb_build_object('pointsBalance', 0, 'lifetimePoints', 0, 'pointValue', 50);
  end if;

  select * into acct
  from public.loyalty_accounts
  where restaurant_id = rest_id
    and customer_phone = clean_phone;

  if not found then
    return jsonb_build_object('pointsBalance', 0, 'lifetimePoints', 0, 'pointValue', 50);
  end if;

  return jsonb_build_object(
    'pointsBalance', acct.points_balance,
    'lifetimePoints', acct.lifetime_points,
    'pointValue', 50
  );
end;
$$;

revoke all on function public.get_public_loyalty_balance(text, text) from public;
grant execute on function public.get_public_loyalty_balance(text, text) to anon, authenticated;

drop function if exists public.create_public_order(
  text,
  public.order_type,
  jsonb,
  text,
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  double precision,
  double precision
);

create or replace function public.create_public_order(
  restaurant_slug text,
  requested_order_type public.order_type,
  requested_items jsonb,
  requested_qr_token text default null,
  requested_table_id uuid default null,
  requested_seat_id uuid default null,
  requested_customer_name text default null,
  requested_customer_phone text default null,
  requested_notes text default null,
  requested_delivery_address text default null,
  requested_delivery_latitude double precision default null,
  requested_delivery_longitude double precision default null,
  requested_redeem_points integer default 0
)
returns table (
  order_id uuid,
  order_reference text,
  order_total numeric,
  payment_required boolean
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  restaurant_record public.restaurants%rowtype;
  item_record record;
  menu_record public.menu_items%rowtype;
  mod_elem jsonb;
  mod_delta numeric(12, 2);
  verified_delta numeric(12, 2);
  base_effective numeric(12, 2);
  unit_final numeric(12, 2);
  created_order_id uuid;
  generated_reference text;
  calculated_subtotal numeric(12, 2) := 0;
  calculated_total numeric(12, 2) := 0;
  item_count integer := 0;
  payment_is_required boolean := false;
  qr_restaurant_id uuid;
  qr_table_id uuid;
  qr_seat_id uuid;
  current_subscription public.subscriptions%rowtype;
  remote_ordering_enabled boolean := false;
  clean_phone text;
  loyalty_acct public.loyalty_accounts%rowtype;
  points_to_redeem integer := 0;
  discount_amount numeric(12, 2) := 0;
  points_earned integer := 0;
begin
  if nullif(trim(restaurant_slug), '') is null then
    raise exception 'Restaurant slug is required';
  end if;

  if requested_items is null
    or jsonb_typeof(requested_items) <> 'array'
    or jsonb_array_length(requested_items) = 0 then
    raise exception 'At least one order item is required';
  end if;

  if jsonb_array_length(requested_items) > 50 then
    raise exception 'An order cannot contain more than 50 lines';
  end if;

  select *
  into restaurant_record
  from public.restaurants
  where public_slug = lower(trim(restaurant_slug))
    and status = 'ACTIVE';

  if not found then
    raise exception 'Restaurant is not available for ordering';
  end if;

  if requested_order_type = 'DINE_IN' then
    if requested_qr_token is null
      or requested_table_id is null
      or requested_seat_id is null then
      raise exception 'A valid table QR context is required for dine-in orders';
    end if;

    select q.restaurant_id, q.table_id, q.seat_id
    into qr_restaurant_id, qr_table_id, qr_seat_id
    from public.qr_codes q
    where q.restaurant_id = restaurant_record.id
      and q.token_hash = encode(digest(requested_qr_token, 'sha256'), 'hex')
      and q.is_active
      and q.revoked_at is null
      and q.table_id = requested_table_id
      and q.seat_id = requested_seat_id;

    if not found then
      raise exception 'QR code or seating context is invalid';
    end if;

    if not exists (
      select 1
      from public.restaurant_tables t
      join public.seats s on s.table_id = t.id
      where t.id = requested_table_id
        and s.id = requested_seat_id
        and t.restaurant_id = restaurant_record.id
        and s.restaurant_id = restaurant_record.id
        and t.is_active
        and s.is_active
    ) then
      raise exception 'Table or seat is not accepting orders';
    end if;
  elsif requested_order_type = 'REMOTE' then
    if nullif(trim(requested_customer_name), '') is null
      or nullif(trim(requested_customer_phone), '') is null then
      raise exception 'Customer name and phone are required for remote orders';
    end if;

    select *
    into current_subscription
    from public.subscriptions
    where restaurant_id = restaurant_record.id
      and status in ('TRIAL', 'ACTIVE', 'PAST_DUE', 'GRACE_PERIOD')
    order by created_at desc
    limit 1;

    if not found then
      raise exception 'Remote ordering is not available for this restaurant';
    end if;

    select coalesce(pe.enabled, false)
    into remote_ordering_enabled
    from public.plan_entitlements pe
    where pe.plan_id = current_subscription.plan_id
      and pe.feature_code = 'remote_ordering';

    if not remote_ordering_enabled then
      raise exception 'Remote ordering is not available for this restaurant';
    end if;

    payment_is_required := true;
  else
    raise exception 'Unsupported order type';
  end if;

  for item_record in
    select
      (line ->> 'menu_item_id')::uuid as menu_item_id,
      (line ->> 'quantity')::integer as quantity,
      coalesce(line -> 'modifiers', '[]'::jsonb) as modifiers
    from jsonb_array_elements(requested_items) as lines(line)
  loop
    if item_record.menu_item_id is null
      or item_record.quantity is null
      or item_record.quantity < 1
      or item_record.quantity > 99 then
      raise exception 'Each item must have a valid menu item and quantity';
    end if;

    select mi.*
    into menu_record
    from public.menu_items mi
    join public.menu_categories mc on mc.id = mi.category_id
    where mi.id = item_record.menu_item_id
      and mi.restaurant_id = restaurant_record.id
      and mi.is_published
      and mi.is_available
      and mc.restaurant_id = restaurant_record.id
      and mc.is_published;

    if not found then
      raise exception 'One or more menu items are unavailable';
    end if;

    mod_delta := 0;
    if jsonb_typeof(item_record.modifiers) = 'array' then
      for mod_elem in select value from jsonb_array_elements(item_record.modifiers)
      loop
        select coalesce(
          (
            select greatest(0, coalesce((opt ->> 'priceDelta')::numeric, 0))
            from jsonb_array_elements(coalesce(menu_record.modifier_groups, '[]'::jsonb)) as grp,
                 jsonb_array_elements(coalesce(grp -> 'options', '[]'::jsonb)) as opt
            where (grp ->> 'name') = (mod_elem ->> 'groupName')
              and (opt ->> 'name') = (mod_elem ->> 'optionName')
            limit 1
          ),
          0
        )
        into verified_delta;
        mod_delta := mod_delta + verified_delta;
      end loop;
    end if;

    base_effective := public.effective_menu_item_price(
      menu_record.price,
      menu_record.happy_hour_price,
      menu_record.happy_hour_start,
      menu_record.happy_hour_end,
      restaurant_record.timezone
    );

    item_count := item_count + 1;
    calculated_subtotal := calculated_subtotal + ((base_effective + mod_delta) * item_record.quantity);
  end loop;

  if item_count = 0 or calculated_subtotal <= 0 then
    raise exception 'Order total must be greater than zero';
  end if;

  clean_phone := regexp_replace(coalesce(requested_customer_phone, ''), '\s+', '', 'g');
  if length(clean_phone) >= 6 then
    if coalesce(requested_redeem_points, 0) > 0 then
      select * into loyalty_acct
      from public.loyalty_accounts
      where restaurant_id = restaurant_record.id
        and customer_phone = clean_phone
      for update;

      if found and loyalty_acct.points_balance > 0 then
        points_to_redeem := least(
          loyalty_acct.points_balance,
          requested_redeem_points,
          floor((calculated_subtotal * 0.5) / 50)::integer
        );
        if points_to_redeem > 0 then
          discount_amount := points_to_redeem * 50;
        end if;
      end if;
    end if;

    points_earned := greatest(1, floor((calculated_subtotal - discount_amount) / 1000)::integer);
  end if;

  calculated_total := greatest(0, calculated_subtotal - discount_amount);
  generated_reference := 'FP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.orders (
    restaurant_id,
    order_reference,
    order_type,
    status,
    table_id,
    seat_id,
    customer_name,
    customer_phone,
    notes,
    delivery_address,
    delivery_latitude,
    delivery_longitude,
    loyalty_points_redeemed,
    loyalty_discount,
    loyalty_points_earned,
    subtotal,
    total
  )
  values (
    restaurant_record.id,
    generated_reference,
    requested_order_type,
    'RECEIVED',
    case when requested_order_type = 'DINE_IN' then requested_table_id end,
    case when requested_order_type = 'DINE_IN' then requested_seat_id end,
    nullif(trim(requested_customer_name), ''),
    nullif(trim(requested_customer_phone), ''),
    nullif(trim(requested_notes), ''),
    case when requested_order_type = 'REMOTE' then nullif(trim(requested_delivery_address), '') end,
    case when requested_order_type = 'REMOTE' then requested_delivery_latitude end,
    case when requested_order_type = 'REMOTE' then requested_delivery_longitude end,
    points_to_redeem,
    discount_amount,
    points_earned,
    calculated_subtotal,
    calculated_total
  )
  returning id into created_order_id;

  if length(clean_phone) >= 6 then
    insert into public.loyalty_accounts (
      restaurant_id,
      customer_phone,
      customer_name,
      points_balance,
      lifetime_points,
      updated_at
    )
    values (
      restaurant_record.id,
      clean_phone,
      nullif(trim(requested_customer_name), ''),
      greatest(0, points_earned - points_to_redeem),
      points_earned,
      now()
    )
    on conflict (restaurant_id, customer_phone) do update
    set
      customer_name = coalesce(excluded.customer_name, public.loyalty_accounts.customer_name),
      points_balance = greatest(0, public.loyalty_accounts.points_balance - points_to_redeem + points_earned),
      lifetime_points = public.loyalty_accounts.lifetime_points + points_earned,
      updated_at = now();
  end if;

  for item_record in
    select
      (line ->> 'menu_item_id')::uuid as menu_item_id,
      (line ->> 'quantity')::integer as quantity,
      coalesce(line -> 'modifiers', '[]'::jsonb) as modifiers,
      nullif(trim(line ->> 'notes'), '') as notes
    from jsonb_array_elements(requested_items) as lines(line)
  loop
    select * into menu_record
    from public.menu_items
    where id = item_record.menu_item_id
      and restaurant_id = restaurant_record.id;

    mod_delta := 0;
    if jsonb_typeof(item_record.modifiers) = 'array' then
      for mod_elem in select value from jsonb_array_elements(item_record.modifiers)
      loop
        select coalesce(
          (
            select greatest(0, coalesce((opt ->> 'priceDelta')::numeric, 0))
            from jsonb_array_elements(coalesce(menu_record.modifier_groups, '[]'::jsonb)) as grp,
                 jsonb_array_elements(coalesce(grp -> 'options', '[]'::jsonb)) as opt
            where (grp ->> 'name') = (mod_elem ->> 'groupName')
              and (opt ->> 'name') = (mod_elem ->> 'optionName')
            limit 1
          ),
          0
        )
        into verified_delta;
        mod_delta := mod_delta + verified_delta;
      end loop;
    end if;

    base_effective := public.effective_menu_item_price(
      menu_record.price,
      menu_record.happy_hour_price,
      menu_record.happy_hour_start,
      menu_record.happy_hour_end,
      restaurant_record.timezone
    );
    unit_final := base_effective + mod_delta;

    insert into public.order_items (
      restaurant_id,
      order_id,
      menu_item_id,
      item_name,
      unit_price,
      quantity,
      line_total,
      selected_modifiers,
      notes
    )
    values (
      restaurant_record.id,
      created_order_id,
      menu_record.id,
      menu_record.name,
      unit_final,
      item_record.quantity,
      unit_final * item_record.quantity,
      case when jsonb_typeof(item_record.modifiers) = 'array' then item_record.modifiers else '[]'::jsonb end,
      item_record.notes
    );
  end loop;

  if payment_is_required then
    insert into public.payments (
      restaurant_id,
      order_id,
      amount,
      method,
      status
    )
    values (
      restaurant_record.id,
      created_order_id,
      calculated_total,
      'OTHER',
      'PENDING'
    );
  end if;

  return query
  select created_order_id, generated_reference, calculated_total, payment_is_required;
end;
$$;

revoke all on function public.create_public_order(
  text,
  public.order_type,
  jsonb,
  text,
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  double precision,
  double precision,
  integer
) from public;

grant execute on function public.create_public_order(
  text,
  public.order_type,
  jsonb,
  text,
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  double precision,
  double precision,
  integer
) to anon, authenticated;

create or replace function public.get_public_order_status(
  requested_order_id uuid,
  requested_order_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  order_record public.orders%rowtype;
  restaurant_record public.restaurants%rowtype;
  latest_payment public.payments%rowtype;
  paid_total numeric(12, 2) := 0;
  remaining_total numeric(12, 2) := 0;
  effective_payment_status text;
  order_items_json jsonb;
begin
  if requested_order_id is null or nullif(trim(requested_order_reference), '') is null then
    raise exception 'Order ID and order reference are required';
  end if;

  select o.*
  into order_record
  from public.orders o
  where o.id = requested_order_id
    and upper(trim(o.order_reference)) = upper(trim(requested_order_reference));

  if not found then
    raise exception 'Order not found';
  end if;

  select *
  into restaurant_record
  from public.restaurants r
  where r.id = order_record.restaurant_id;

  select coalesce(sum(p.amount), 0)
  into paid_total
  from public.payments p
  where p.order_id = order_record.id
    and p.status = 'CONFIRMED';

  remaining_total := greatest(0, order_record.total - paid_total);

  select p.*
  into latest_payment
  from public.payments p
  where p.order_id = order_record.id
  order by p.created_at desc
  limit 1;

  if paid_total >= order_record.total - 0.01 and order_record.total > 0 then
    effective_payment_status := 'CONFIRMED';
  elsif paid_total > 0 then
    effective_payment_status := 'PARTIAL';
  else
    effective_payment_status := latest_payment.status::text;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'menuItemId', oi.menu_item_id,
        'itemName', oi.item_name,
        'quantity', oi.quantity,
        'unitPrice', oi.unit_price,
        'lineTotal', oi.line_total,
        'selectedModifiers', coalesce(oi.selected_modifiers, '[]'::jsonb),
        'notes', oi.notes
      )
      order by oi.created_at asc
    ),
    '[]'::jsonb
  )
  into order_items_json
  from public.order_items oi
  where oi.order_id = order_record.id;

  return jsonb_build_object(
    'orderId', order_record.id,
    'orderReference', order_record.order_reference,
    'orderType', order_record.order_type,
    'status', order_record.status,
    'subtotal', order_record.subtotal,
    'total', order_record.total,
    'currency', coalesce(restaurant_record.currency, 'UGX'),
    'restaurantName', restaurant_record.name,
    'restaurantPhone', restaurant_record.phone,
    'customerName', order_record.customer_name,
    'notes', order_record.notes,
    'loyaltyDiscount', order_record.loyalty_discount,
    'loyaltyPointsRedeemed', order_record.loyalty_points_redeemed,
    'loyaltyPointsEarned', order_record.loyalty_points_earned,
    'createdAt', order_record.created_at,
    'acceptedAt', order_record.accepted_at,
    'completedAt', order_record.completed_at,
    'updatedAt', order_record.updated_at,
    'paymentStatus', effective_payment_status,
    'paymentMethod', latest_payment.method,
    'paidAmount', paid_total,
    'remainingAmount', remaining_total,
    'items', order_items_json
  );
end;
$$;

revoke all on function public.get_public_order_status(uuid, text) from public;
grant execute on function public.get_public_order_status(uuid, text) to anon, authenticated;
