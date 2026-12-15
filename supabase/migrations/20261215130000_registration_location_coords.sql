alter table public.registration_applications
  add column if not exists address text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

drop function if exists public.create_registration_application(text, text, text, text, text);

create or replace function public.create_registration_application(
  business_name text,
  public_slug text,
  owner_name text,
  contact_email text,
  contact_phone text default null,
  address text default null,
  latitude double precision default null,
  longitude double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  created_application_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  if nullif(trim(business_name), '') is null
    or nullif(trim(public_slug), '') is null
    or nullif(trim(owner_name), '') is null
    or nullif(trim(contact_email), '') is null then
    raise exception 'Business, owner and contact details are required';
  end if;

  insert into public.registration_applications (
    applicant_user_id,
    business_name,
    public_slug,
    owner_name,
    contact_email,
    contact_phone,
    address,
    latitude,
    longitude
  )
  values (
    auth.uid(),
    trim(business_name),
    lower(trim(public_slug)),
    trim(owner_name),
    lower(trim(contact_email)),
    nullif(trim(contact_phone), ''),
    nullif(trim(address), ''),
    latitude,
    longitude
  )
  returning id into created_application_id;

  return created_application_id;
exception
  when unique_violation then
    raise exception 'A registration already uses this public slug';
end;
$$;

revoke all on function public.create_registration_application(text, text, text, text, text, text, double precision, double precision) from public;
grant execute on function public.create_registration_application(text, text, text, text, text, text, double precision, double precision) to authenticated;

create or replace function public.approve_registration_application(
  application_id uuid,
  selected_plan_id uuid default null,
  trial_days integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  application_record public.registration_applications%rowtype;
  created_restaurant_id uuid;
  owner_role_id uuid;
begin
  if not public.is_platform_user('PLATFORM_ADMIN') then
    raise exception 'Only a platform administrator can approve registrations';
  end if;

  if trial_days < 0 or trial_days > 365 then
    raise exception 'Trial duration must be between 0 and 365 days';
  end if;

  if selected_plan_id is not null and not exists (
    select 1
    from public.subscription_plans
    where id = selected_plan_id
      and is_active
  ) then
    raise exception 'Selected subscription plan is not active';
  end if;

  select *
  into application_record
  from public.registration_applications
  where id = application_id
  for update;

  if not found then
    raise exception 'Registration application not found';
  end if;

  if application_record.status not in ('PENDING_APPROVAL', 'MORE_INFORMATION_REQUIRED') then
    raise exception 'Registration application is not awaiting approval';
  end if;

  if exists (
    select 1
    from public.restaurants
    where public_slug = application_record.public_slug
  ) then
    raise exception 'A restaurant already uses this public slug';
  end if;

  insert into public.restaurants (
    owner_user_id,
    name,
    public_slug,
    phone,
    address,
    latitude,
    longitude
  )
  values (
    application_record.applicant_user_id,
    application_record.business_name,
    application_record.public_slug,
    application_record.contact_phone,
    application_record.address,
    application_record.latitude,
    application_record.longitude
  )
  returning id into created_restaurant_id;

  insert into public.roles (restaurant_id, name, preset)
  values (created_restaurant_id, 'Owner', 'OWNER')
  returning id into owner_role_id;

  insert into public.user_roles (user_id, restaurant_id, role_id)
  values (
    application_record.applicant_user_id,
    created_restaurant_id,
    owner_role_id
  );

  if selected_plan_id is not null then
    insert into public.subscriptions (
      restaurant_id,
      plan_id,
      status,
      trial_ends_at,
      current_period_end
    )
    values (
      created_restaurant_id,
      selected_plan_id,
      case when trial_days > 0 then 'TRIAL'::public.subscription_status
        else 'ACTIVE'::public.subscription_status
      end,
      case when trial_days > 0 then now() + make_interval(days => trial_days) end,
      now() + interval '1 month'
    );
  end if;

  update public.registration_applications
  set
    status = 'APPROVED',
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    decision_reason = null
  where id = application_id;

  insert into public.audit_logs (
    restaurant_id,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    created_restaurant_id,
    auth.uid(),
    'registration.approved',
    'registration_application',
    application_id,
    jsonb_build_object(
      'selected_plan_id', selected_plan_id,
      'trial_days', trial_days
    )
  );

  return created_restaurant_id;
end;
$$;
