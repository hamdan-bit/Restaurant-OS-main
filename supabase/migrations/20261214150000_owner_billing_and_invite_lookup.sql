-- Priority 3: Self-service owner billing plan changes & pending manager invitation lookup

create or replace function public.change_owner_subscription_plan(
  target_restaurant_id uuid,
  target_plan_id uuid,
  billing_cycle text default 'MONTHLY'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  restaurant_record public.restaurants%rowtype;
  plan_record public.subscription_plans%rowtype;
  existing_sub public.subscriptions%rowtype;
  resolved_sub_id uuid;
  period_interval interval;
  charge_amount numeric(12, 2);
  invoice_ref text;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  select *
  into restaurant_record
  from public.restaurants
  where id = target_restaurant_id
    and owner_user_id = auth.uid();

  if not found then
    raise exception 'Only the restaurant owner can manage subscription billing';
  end if;

  select *
  into plan_record
  from public.subscription_plans
  where id = target_plan_id
    and is_active = true;

  if not found then
    raise exception 'Selected subscription plan is not available';
  end if;

  if upper(coalesce(billing_cycle, 'MONTHLY')) = 'ANNUAL' then
    period_interval := interval '1 year';
    charge_amount := plan_record.annual_price;
  else
    period_interval := interval '1 month';
    charge_amount := plan_record.monthly_price;
  end if;

  select *
  into existing_sub
  from public.subscriptions
  where restaurant_id = target_restaurant_id
    and status in ('TRIAL', 'ACTIVE', 'PAST_DUE', 'GRACE_PERIOD')
  order by created_at desc
  limit 1
  for update;

  if found then
    update public.subscriptions
    set
      plan_id = plan_record.id,
      status = 'ACTIVE',
      current_period_end = now() + period_interval,
      cancelled_at = null,
      updated_at = now()
    where id = existing_sub.id
    returning id into resolved_sub_id;
  else
    insert into public.subscriptions (
      restaurant_id,
      plan_id,
      status,
      starts_at,
      current_period_end
    )
    values (
      target_restaurant_id,
      plan_record.id,
      'ACTIVE',
      now(),
      now() + period_interval
    )
    returning id into resolved_sub_id;
  end if;

  invoice_ref := 'SELF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.subscription_invoices (
    subscription_id,
    amount,
    currency,
    status,
    due_at,
    paid_at,
    provider_reference
  )
  values (
    resolved_sub_id,
    charge_amount,
    coalesce(restaurant_record.currency, 'UGX'),
    'PAID',
    now(),
    now(),
    invoice_ref
  );

  insert into public.audit_logs (
    restaurant_id,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    target_restaurant_id,
    auth.uid(),
    'subscription.plan_changed',
    'subscription',
    resolved_sub_id,
    jsonb_build_object(
      'plan_id', plan_record.id,
      'plan_name', plan_record.name,
      'billing_cycle', upper(coalesce(billing_cycle, 'MONTHLY')),
      'amount', charge_amount,
      'invoice_reference', invoice_ref
    )
  );

  return resolved_sub_id;
end;
$$;

create or replace function public.get_my_pending_manager_invitations()
returns table (
  id uuid,
  restaurant_id uuid,
  restaurant_name text,
  restaurant_slug text,
  restaurant_address text,
  email text,
  full_name text,
  preset text,
  expires_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_email text;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  select au.email
  into caller_email
  from auth.users au
  where au.id = auth.uid();

  if caller_email is null then
    return;
  end if;

  return query
  select
    mi.id,
    mi.restaurant_id,
    r.name as restaurant_name,
    r.slug as restaurant_slug,
    r.address as restaurant_address,
    mi.email,
    mi.full_name,
    mi.preset,
    mi.expires_at,
    mi.created_at
  from public.manager_invitations mi
  join public.restaurants r on r.id = mi.restaurant_id
  where mi.status = 'PENDING'
    and mi.expires_at > now()
    and lower(mi.email) = lower(caller_email)
  order by mi.created_at desc;
end;
$$;

revoke all on function public.change_owner_subscription_plan(uuid, uuid, text) from public;
revoke all on function public.get_my_pending_manager_invitations() from public;
grant execute on function public.change_owner_subscription_plan(uuid, uuid, text) to authenticated;
grant execute on function public.get_my_pending_manager_invitations() to authenticated;
