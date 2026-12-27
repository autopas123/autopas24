-- Additive and safe to re-run: no rows are changed or removed. Anonymous quotes keep working.
alter table public.enquiries add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists enquiries_user_id_idx on public.enquiries (user_id);
grant insert (user_id) on public.enquiries to authenticated;
alter policy "anyone can submit" on public.enquiries
  with check (status = 'new' and user_id is not distinct from (select auth.uid()));
do $policy$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'enquiries' and policyname = 'customers read own enquiries') then
    create policy "customers read own enquiries" on public.enquiries
      for select to authenticated using (user_id = (select auth.uid()));
  end if;
end $policy$;
