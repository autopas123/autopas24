-- AUTOPAS24 Platform Tables, RBAC, Device Management, Support Tickets & Audit Logs
-- Additive and idempotent. Does NOT alter or delete existing enquiries or customer_profiles data.
-- Review carefully and run in Supabase SQL Editor with owner role.

-- 1. Shared updated_at trigger helper
create or replace function public.set_row_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Admin RBAC table (only service_role / database owner manages membership)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin', 'owner')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on public.admin_users from public, anon, authenticated;
grant select on public.admin_users to authenticated;

drop policy if exists "Admins can view own admin record" on public.admin_users;
create policy "Admins can view own admin record"
  on public.admin_users for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 3. Customer-registered Gate Automation Controllers (ESP32 + SinricPro)
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  serial_number text not null unique,
  sinric_device_id text unique,
  gate_type text not null default 'Sliding gate',
  model text not null default 'Controller V1',
  firmware_version text,
  status text not null default 'pending_verification',
  safety_interlock_confirmed boolean not null default false,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint devices_name_length check (char_length(name) between 2 and 80),
  constraint devices_serial_format check (serial_number ~ '^[A-Z0-9][A-Z0-9\-_]{5,39}$'),
  constraint devices_sinric_format check (sinric_device_id is null or sinric_device_id ~ '^[a-fA-F0-9]{24}$'),
  constraint devices_gate_type_valid check (gate_type in (
    'Sliding gate', 'Swing gate', 'Garage door', 'Rooftop automation',
    'Pedestrian gate', 'Commercial door', 'Custom controller'
  )),
  constraint devices_status_valid check (status in (
    'pending_verification', 'online', 'offline', 'maintenance', 'disabled'
  ))
);

create index if not exists devices_user_id_idx on public.devices (user_id);
create index if not exists devices_status_idx on public.devices (status);

alter table public.devices enable row level security;
revoke all on public.devices from public, anon;
grant select, insert, update, delete on public.devices to authenticated;

drop policy if exists "Owners can view own devices" on public.devices;
create policy "Owners can view own devices"
  on public.devices for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Owners can register own devices" on public.devices;
create policy "Owners can register own devices"
  on public.devices for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending_verification'
    and last_seen_at is null
  );

drop policy if exists "Owners can update own devices" on public.devices;
create policy "Owners can update own devices"
  on public.devices for update to authenticated
  using (user_id = (select auth.uid()) or public.is_admin())
  with check (
    (user_id = (select auth.uid()) and status in ('pending_verification', 'maintenance', 'disabled'))
    or public.is_admin()
  );

drop policy if exists "Owners can remove own devices" on public.devices;
create policy "Owners can remove own devices"
  on public.devices for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop trigger if exists set_devices_updated_at on public.devices;
create trigger set_devices_updated_at
  before update on public.devices for each row
  execute function public.set_row_updated_at();

-- 4. Customer Support Tickets
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_ref text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid references public.devices(id) on delete set null,
  subject text not null,
  category text not null default 'technical',
  priority text not null default 'normal',
  message text not null,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint support_ref_format check (ticket_ref ~ '^SUP-[A-Z0-9]{8,12}$'),
  constraint support_subject_length check (char_length(subject) between 3 and 140),
  constraint support_message_length check (char_length(message) between 10 and 3000),
  constraint support_category_valid check (category in ('technical', 'installation', 'billing', 'safety', 'account', 'general')),
  constraint support_priority_valid check (priority in ('low', 'normal', 'high', 'urgent')),
  constraint support_status_valid check (status in ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed'))
);

create index if not exists support_tickets_user_id_idx on public.support_tickets (user_id);
create index if not exists support_tickets_status_idx on public.support_tickets (status);
create index if not exists support_tickets_created_at_idx on public.support_tickets (created_at desc);

alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from public, anon;
grant select, insert on public.support_tickets to authenticated;
grant update on public.support_tickets to authenticated;

drop policy if exists "Owners can view own support tickets" on public.support_tickets;
create policy "Owners can view own support tickets"
  on public.support_tickets for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Owners can create own support tickets" on public.support_tickets;
create policy "Owners can create own support tickets"
  on public.support_tickets for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'open'
    and (
      device_id is null
      or exists (
        select 1 from public.devices d
        where d.id = device_id and d.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Admins can update support tickets" on public.support_tickets;
create policy "Admins can update support tickets"
  on public.support_tickets for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop trigger if exists set_support_tickets_updated_at on public.support_tickets;
create trigger set_support_tickets_updated_at
  before update on public.support_tickets for each row
  execute function public.set_row_updated_at();

-- 5. Append-only Audit Logs
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_hash text,
  created_at timestamptz not null default now(),
  constraint audit_action_length check (char_length(action) between 2 and 80),
  constraint audit_target_type_length check (char_length(target_type) between 2 and 60)
);

create index if not exists audit_logs_actor_idx on public.audit_logs (actor_user_id);
create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);

alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon;
grant select, insert on public.audit_logs to authenticated;

drop policy if exists "Admins can view audit logs" on public.audit_logs;
create policy "Admins can view audit logs"
  on public.audit_logs for select to authenticated
  using (public.is_admin());

drop policy if exists "Authenticated users can append own audit logs" on public.audit_logs;
create policy "Authenticated users can append own audit logs"
  on public.audit_logs for insert to authenticated
  with check (actor_user_id = (select auth.uid()));
