create table if not exists public.pos_connections (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique references public.restaurants(id) on delete cascade,
  provider text not null check (provider in ('WEBHOOK', 'LOYVERSE', 'ODOO')),
  enabled boolean not null default false,
  status text not null default 'DISCONNECTED' check (status in ('DISCONNECTED', 'CONNECTED', 'ERROR')),
  endpoint_url text,
  api_key text,
  webhook_secret text,
  external_store_id text,
  config jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_pos_connections_updated_at
  before update on public.pos_connections
  for each row execute function public.set_updated_at();

alter table public.pos_connections enable row level security;

create policy "owners can manage their pos connection"
  on public.pos_connections for all
  using (
    exists (
      select 1
      from public.restaurants r
      where r.id = restaurant_id
        and r.owner_user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.restaurants r
      where r.id = restaurant_id
        and r.owner_user_id = auth.uid()
    )
  );

create policy "platform users can view pos connections"
  on public.pos_connections for select
  using (public.is_platform_user());

alter table public.orders
  add column if not exists external_pos_order_id text,
  add column if not exists pos_synced_at timestamptz;
