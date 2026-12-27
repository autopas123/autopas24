create table if not exists public.customer_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_profiles_name_length check (char_length(full_name) <= 120),
  constraint customer_profiles_phone_length check (char_length(phone) <= 25)
);

alter table public.customer_profiles enable row level security;

drop policy if exists "Customers can view own profile" on public.customer_profiles;
create policy "Customers can view own profile"
  on public.customer_profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Customers can update own profile" on public.customer_profiles;
create policy "Customers can update own profile"
  on public.customer_profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

grant select, update on public.customer_profiles to authenticated;
revoke all on public.customer_profiles from anon;

create or replace function public.handle_new_customer_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.customer_profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''),
          coalesce(new.raw_user_meta_data ->> 'phone', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_customer_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_customer_profile on auth.users;
create trigger on_auth_user_created_customer_profile
  after insert on auth.users for each row
  execute function public.handle_new_customer_profile();

create or replace function public.set_customer_profile_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_customer_profile_updated_at on public.customer_profiles;
create trigger set_customer_profile_updated_at
  before update on public.customer_profiles for each row
  execute function public.set_customer_profile_updated_at();
