insert into storage.buckets (id, name, public)
values ('restaurant-logos', 'restaurant-logos', true)
on conflict (id) do update set public = excluded.public;

create policy "public can view restaurant logos"
  on storage.objects for select
  using (bucket_id = 'restaurant-logos');

create policy "authorized users can upload restaurant logos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'restaurant-logos'
    and public.has_tenant_permission(
      ((storage.foldername(name))[1])::uuid,
      'settings.manage'
    )
  );

create policy "authorized users can update restaurant logos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'restaurant-logos'
    and public.has_tenant_permission(
      ((storage.foldername(name))[1])::uuid,
      'settings.manage'
    )
  )
  with check (
    bucket_id = 'restaurant-logos'
    and public.has_tenant_permission(
      ((storage.foldername(name))[1])::uuid,
      'settings.manage'
    )
  );

create policy "authorized users can delete restaurant logos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'restaurant-logos'
    and public.has_tenant_permission(
      ((storage.foldername(name))[1])::uuid,
      'settings.manage'
    )
  );
