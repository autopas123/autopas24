# AUTOPAS24 — Smart Gate Automation Controller V1

**Tagline:** Secure Cloud Gate Automation  
**Owner:** Karthik P. (`autopas24@gmail.com`)  
**Website:** https://autopas24.vercel.app  
**Repository:** https://github.com/autopas123/autopas24

## Architecture
- **Frontend:** Static HTML5, CSS3, Bootstrap 5, Vanilla JS (strict CSP: `script-src 'self'`).
- **Backend API:** Zero-dependency Node.js 20+ Vercel Functions under `api/`:
  - `GET /api/health` — integration status flags (never exposes secrets).
  - `GET|POST /api/enquiries` — quote/contact submission (rate-limited, honeypot, validated, verified JWT linking) and authenticated customer enquiry history.
  - `GET|POST|PATCH|DELETE /api/devices` — authenticated ESP32 controller registration and management.
  - `POST /api/device-command` — authenticated command gatekeeper enforcing ownership, safety acknowledgement, audit logging, and truth-mode hardware checks.
  - `GET|POST /api/support` — authenticated customer support tickets.
- **Database & Auth:** Supabase PostgreSQL with Row Level Security (RLS) and Supabase Auth.
- **IoT Hardware:** ESP32 + SinricPro firmware sketch with hardware safety interlocks under `firmware/`.

## Local Verification
```bash
npm run check
npm test
```

## Database Migrations (Supabase)
Apply these **additive, idempotent** SQL migrations in the Supabase SQL Editor (owner role):
1. `supabase/migrations/202612270001_customer_profiles_auth_and_rls.sql` (already applied on production)
2. `supabase/migrations/202612270002_enquiry_ownership.sql` (already applied on production)
3. `supabase/migrations/202701020001_platform_tables_rls_audit.sql` (**pending manual application** — creates `admin_users`, `is_admin()`, `devices`, `support_tickets`, and `audit_logs` with strict RLS)

Rollback script for migration 3 is in `supabase/rollback/202701020001_platform_tables_rls_audit_undo.sql`.

## Environment Variables (Vercel Project Settings)
Copy keys from `.env.example` into Vercel Project Settings → Environment Variables (never commit real secrets):
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` *(optional, server-side audit logging only)*
- `ALLOWED_ORIGINS` *(default: `https://autopas24.vercel.app`)*
- `SINRICPRO_APP_KEY` / `SINRICPRO_APP_SECRET` *(optional, required only once physical hardware is commissioned)*

## Hardware / ESP32 Integration
See `firmware/README.md` for wiring, fail-safe Normally-Closed Emergency Stop / Photocell checklists, and SinricPro setup.
