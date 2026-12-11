# Production Deployment Checklist (Vercel + Supabase + Resend)

## 1. Pre-Deployment Code & Quality Verification
- [ ] Run `npm run lint` (0 errors)
- [ ] Run `npm run typecheck` (`tsc --noEmit`, 0 errors)
- [ ] Run `npm test` (all unit & integration tests passing)
- [ ] Run `npm run build` (clean Next.js production build)
- [ ] Confirm `.env.local` and any real secrets are not tracked by Git

## 2. Supabase Production Configuration
- [ ] Create dedicated production Supabase project (separate from local/staging)
- [ ] Apply all 8 migrations in `supabase/migrations/` in chronological order (including `202612070001_registration_and_approval.sql`, `202612070002_migration_corrections.sql`, and `202612100001_campus_geofence.sql`)
- [ ] Confirm RLS is enabled and forced (`FORCE ROW LEVEL SECURITY`) on all 14 tables (including `teacher_invites`, `registration_requests`, `account_approvals`, `campus_geofences`)
- [ ] Verify the seeded `public.campus_geofences` coordinates (`12.859314, 77.542758`) against Google Maps and tune `radius_meters` / `max_accuracy_meters` after testing inside campus buildings and at the gate
- [ ] Confirm public self-registration remains disabled in **Authentication -> Providers -> Email** (the app uses the service-role Admin API for registration)
- [ ] Set **Site URL** to `https://<your-production-domain>` and add Redirect URLs
- [ ] Provision initial faculty (`role = 'teacher'`) accounts securely (do **not** run `scripts/seed-dev.ts` in production)

## 3. Resend Email Sender Configuration
- [ ] Add your sending domain in [Resend Domains](https://resend.com/domains)
- [ ] Publish required **SPF**, **DKIM**, and **DMARC** DNS records and wait for `Verified` status
- [ ] Set `RESEND_FROM_EMAIL` to an address on the verified domain (e.g., `EduTrack Attendance <attendance@yourdomain.com>`)
- [ ] Generate a dedicated production `RESEND_API_KEY` with sending permissions

## 4. Vercel Project & Cron Configuration
- [ ] Import repository into Vercel (Framework Preset: **Next.js**, Node.js `22.x` or `24.x`)
- [ ] Configure Production Environment Variables in **Project Settings -> Environment Variables**:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (Server-only, encrypted)
  - `RESEND_API_KEY` (Server-only, encrypted)
  - `RESEND_FROM_EMAIL`
  - `CRON_SECRET` (Generate with `openssl rand -hex 32`)
  - `REMINDER_COOLDOWN_HOURS=72`
  - `NEXT_PUBLIC_APP_URL=https://<your-production-domain>`
  - `ALLOWED_EMAIL_DOMAINS=<your-college-domain>` (optional but recommended; restricts registration to institutional email addresses)
- [ ] Confirm `vercel.json` Cron job (`0 8 * * *` -> `/api/cron/attendance-reminders`) is active after deployment (Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` when `CRON_SECRET` is configured)

## 5. Post-Deployment Smoke Verification
- [ ] Visit `/teacher` while logged out -> redirects to `/login`
- [ ] Visit `/register` -> both Teacher and Student tabs render; student registration creates a pending request
- [ ] Sign in as Teacher -> lands on `/teacher`, create test class/student, verify `/teacher/students`
- [ ] Approve a pending student in `/teacher/approvals` -> student reaches `/student` after refresh
- [ ] Invite a teacher from `/teacher/approvals` -> invite email/link issued and registration completes as pending
- [ ] Pending/rejected user is routed to `/pending` and cannot access `/teacher/*` or `/student/*`
- [ ] Sign in as Student -> lands on `/student`, confirm `/teacher` redirects to `/student`
- [ ] Confirm production is served strictly over **HTTPS** (`https://`) — browser geolocation and camera access both require a secure context
- [ ] Test manual attendance (requires no location) + 90s QR check-in **inside** campus (succeeds with audit coordinates stored) + QR check-in **outside** campus (rejected with `403` and distance message; no record written) + session close
- [ ] Confirm direct PostgREST RPC calls to `submit_qr_attendance` with off-campus coordinates, poor accuracy, or `null` location are rejected by Postgres
- [ ] Verify `/api/cron/attendance-reminders` returns `401` without header and `200` with `Authorization: Bearer <CRON_SECRET>`
- [ ] Verify CSV and PDF exports download cleanly from `/teacher/reports` and `/student/attendance`
