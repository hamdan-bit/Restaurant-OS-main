-- Fix column name in get_my_pending_manager_invitations (restaurants.public_slug)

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
    r.public_slug as restaurant_slug,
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
