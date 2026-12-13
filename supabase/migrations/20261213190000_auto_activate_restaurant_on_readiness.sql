create or replace function public.maybe_activate_restaurant(target_restaurant_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_status public.restaurant_status;
  has_menu_ready boolean;
  has_table_ready boolean;
  has_seat_ready boolean;
begin
  select r.status
  into current_status
  from public.restaurants r
  where r.id = target_restaurant_id;

  if current_status is distinct from 'PENDING_SETUP'::public.restaurant_status then
    return false;
  end if;

  select exists (
    select 1
    from public.menu_items mi
    where mi.restaurant_id = target_restaurant_id
      and mi.is_published = true
      and mi.is_available = true
  )
  into has_menu_ready;

  if not has_menu_ready then
    return false;
  end if;

  select exists (
    select 1
    from public.restaurant_tables rt
    where rt.restaurant_id = target_restaurant_id
      and rt.is_active = true
  )
  into has_table_ready;

  if not has_table_ready then
    return false;
  end if;

  select exists (
    select 1
    from public.seats s
    where s.restaurant_id = target_restaurant_id
      and s.is_active = true
  )
  into has_seat_ready;

  if not has_seat_ready then
    return false;
  end if;

  update public.restaurants
  set
    status = 'ACTIVE'::public.restaurant_status,
    updated_at = now()
  where id = target_restaurant_id
    and status = 'PENDING_SETUP'::public.restaurant_status;

  if found then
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
      'restaurant.auto_activated',
      'restaurant',
      target_restaurant_id,
      jsonb_build_object('reason', 'readiness_completed')
    );
    return true;
  end if;

  return false;
end;
$$;

create or replace function public.trigger_maybe_activate_restaurant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.maybe_activate_restaurant(new.restaurant_id);
  return new;
end;
$$;

drop trigger if exists trg_menu_items_auto_activate on public.menu_items;
create trigger trg_menu_items_auto_activate
after insert or update of is_published, is_available on public.menu_items
for each row
execute function public.trigger_maybe_activate_restaurant();

drop trigger if exists trg_tables_auto_activate on public.restaurant_tables;
create trigger trg_tables_auto_activate
after insert or update of is_active on public.restaurant_tables
for each row
execute function public.trigger_maybe_activate_restaurant();

drop trigger if exists trg_seats_auto_activate on public.seats;
create trigger trg_seats_auto_activate
after insert or update of is_active on public.seats
for each row
execute function public.trigger_maybe_activate_restaurant();

do $$
declare
  pending_restaurant record;
begin
  for pending_restaurant in
    select id
    from public.restaurants
    where status = 'PENDING_SETUP'::public.restaurant_status
  loop
    perform public.maybe_activate_restaurant(pending_restaurant.id);
  end loop;
end;
$$;
