# Supabase Dashboard & Local Configuration Guide

## 1. Create Supabase Project & Copy Keys
1. Sign in to the [Supabase Dashboard](https://supabase.com/dashboard) and create a new PostgreSQL project.
2. Go to **Project Settings -> API** and copy:
   - **Project URL** -> `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / public key** -> `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role secret key** -> `SUPABASE_SERVICE_ROLE_KEY` *(server-only; never prefix with `NEXT_PUBLIC_`)*

## 2. Configure `.env.local`
Copy `.env.example` to `.env.local` and fill in your real project values:
```bash
cp .env.example .env.local
```

## 3. Configure Authentication Providers & URLs
1. Open **Authentication -> Providers -> Email**:
   - Ensure **Email** provider is enabled.
   - Keep **Allow new users to sign up** disabled. The app creates accounts through secure server actions using the service-role Admin API, so public sign-up must stay off to prevent bypassing the approval workflow.
   - For local development testing, optionally disable **Confirm email** (or ensure provisioned users have `email_confirm: true`, which the app and seed script already set).
2. Open **Authentication -> URL Configuration**:
   - Set **Site URL** to `http://localhost:3000` (or your production domain).
   - Add `http://localhost:3000/**` (and `https://your-production-domain/**`) to **Redirect URLs**.

## 4. Apply Database Migrations
Run the SQL migrations in exact timestamp order via the Supabase **SQL Editor** or Supabase CLI (`supabase db push`):
1. `supabase/migrations/202612010001_create_profiles_and_rls.sql`
2. `supabase/migrations/202612010002_academic_management.sql`
3. `supabase/migrations/202612010003_manual_attendance.sql`
4. `supabase/migrations/202612010004_qr_attendance.sql`
5. `supabase/migrations/202612010005_notifications_and_reminders.sql`
6. `supabase/migrations/202612070001_registration_and_approval.sql`
7. `supabase/migrations/202612070002_migration_corrections.sql`
8. `supabase/migrations/202612100001_campus_geofence.sql`

Verify in **Database -> Tables** that Row Level Security (RLS) is enabled and forced on all 14 tables (`profiles`, `classes`, `subjects`, `class_enrollments`, `subject_teachers`, `attendance_sessions`, `attendance_records`, `attendance_qr_tokens`, `notifications`, `notification_delivery_logs`, `teacher_invites`, `registration_requests`, `account_approvals`, `campus_geofences`).

### Campus Geofence Seed & Tuning
Migration `202612100001_campus_geofence.sql` seeds one active row in `public.campus_geofences` for **K S School of Engineering and Management** (`latitude = 12.859314`, `longitude = 77.542758`, `radius_meters = 300`, `max_accuracy_meters = 150`). Before going live, verify the campus center on Google Maps (right-click campus -> copy coordinates) and update the row in the Supabase **SQL Editor** if needed:
```sql
update public.campus_geofences
set latitude = 12.859314,
    longitude = 77.542758,
    radius_meters = 300,
    max_accuracy_meters = 150
where name = 'K S School of Engineering and Management';
```
See [`docs/geofencing.md`](./geofencing.md) for full operational and security details.

### Self-Registration & Approval
- Registration is available at `/register` for both students and teachers.
- Student accounts are created as **pending** and grant no protected access until a teacher approves them in `/teacher/approvals`.
- Teacher registration is **invite-only**: an approved teacher issues a single-use invitation that is bound to the invitee's email.
- Pending/rejected users can sign in and are routed to `/pending`; they cannot access attendance data.

## 5. Seed Development Data (Local / Dev Only)
Run once in development (never in production):
```bash
npm run db:seed
```
Default seeded accounts (`scripts/seed-dev.ts`):
- Teacher: `teacher@edutrack.local` / `TeacherPassword123!`
- Student 1: `student1@edutrack.local` / `StudentPassword123!`
- Student 2: `student2@edutrack.local` / `StudentPassword123!`
