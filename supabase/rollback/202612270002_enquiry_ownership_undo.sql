-- Undo for 202612270002. Deploy the previous website first.
-- Warning: dropping user_id loses which customer owns each quote. Export (ref, user_id) beforehand.
alter policy "anyone can submit" on public.enquiries with check (status = 'new');
drop policy if exists "customers read own enquiries" on public.enquiries;
drop index if exists public.enquiries_user_id_idx;
alter table public.enquiries drop column if exists user_id;
