-- Rollback script for 202701020001_platform_tables_rls_audit.sql
-- WARNING: Only run manually if you intend to remove these newly created tables and their data.

drop table if exists public.audit_logs;
drop table if exists public.support_tickets;
drop table if exists public.devices;
drop function if exists public.is_admin();
drop table if exists public.admin_users;
drop function if exists public.set_row_updated_at();
