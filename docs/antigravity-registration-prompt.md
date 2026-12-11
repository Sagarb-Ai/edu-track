# Prompt for Antigravity — Teacher & Student Self-Registration with Approval

Copy everything below into Antigravity.

---

You are working in an existing **Student Attendance Management System** repository. Implement a self-service registration feature with separate **Teacher** and **Student** flows, an approval workflow, and login/status routing. Do not break existing login, dashboards, database schema, or RLS.

## Stack
Next.js 16 App Router (route protection lives in `src/proxy.ts`, NOT `middleware.ts`; page `searchParams` is a `Promise`), React 19, TypeScript, Tailwind, shadcn-style UI built on Base UI primitives, Supabase Postgres + Auth via `@supabase/ssr`, Zod, React Hook Form. Tests use Vitest; E2E uses Playwright.

Before writing code, read the relevant guides in `node_modules/next/dist/docs/` (proxy, Promise `searchParams`, route handlers) and inspect existing conventions. Note: Base UI `Button` has no `asChild` — use `buttonVariants` with `Link`. Base UI `Select` uses `value`/`onValueChange` (may pass `null`) and `SelectValue` takes a render function.

## Current architecture (verify before coding)
- `public.profiles` is the **single source of authorization**. Columns: `id` (FK `auth.users`), `email` unique, `full_name`, `role` in (`teacher`,`student`), `student_id_number` unique, `department`, `created_by`, timestamps. There are NO separate `teachers`/`students` tables.
- `public.current_user_role()` (SECURITY DEFINER) drives RLS. Pending users have **no profile row**, so RLS denies them automatically.
- Auth is login-only today; `signUp` is unused. Students are provisioned by teachers through the service-role admin client (`createSupabaseAdminClient()`).
- Route protection: `src/proxy.ts` redirects by role; `requireAuth()` guards layouts.
- Supabase public sign-up must remain **disabled**; create auth users server-side with the Admin API inside server actions.

## Goal
Add a professional public `/register` page with **Teacher** and **Student** tabs, an approval workflow, and login/status routing — without rewriting the existing schema or auth.

## Agreed design decisions
1. Extend `profiles`; do not create separate teacher/student profile tables.
2. Teacher registration is **invite-only**; any approved teacher can approve requests.
3. Activation is **approval-gated** (no email-verification step; use `email_confirm: true`).
4. Collect requested class/section at signup; teachers may optionally assign real class enrollments at approval.
5. Rejected applicants are blocked from re-registering the same email/ID (clear "contact faculty" message).
6. Use a lightweight in-memory rate limiter for public registration actions.
7. Add a trusted `scripts/provision-teacher.ts` bootstrap for the first teacher.

## Database migration
Create `supabase/migrations/202612070001_registration_and_approval.sql` (runs after the existing 5 migrations). Additive changes only.

- `profiles`: add nullable `employee_id text`, `phone text`, `semester text`, `class_section text`; partial unique index on `employee_id` where not null.
- `teacher_invites`: `id` uuid PK, `email` text, `token_hash` text unique (store **hash only**), `department`, `created_by` FK `profiles(id)`, `expires_at`, `used_at`, `created_at`.
- `registration_requests`: `id`, `user_id` uuid unique FK `auth.users(id)` on delete cascade, `email`, `full_name`, `requested_role` check (`teacher`,`student`), `employee_id`, `student_id_number`, `department`, `phone`, `class_section`, `semester`, `status` default `pending` check (`pending`,`approved`,`rejected`), `invite_id` FK `teacher_invites`, `rejection_reason`, `reviewed_by` FK `profiles`, `reviewed_at`, timestamps. Add `updated_at` trigger using existing `public.set_updated_at()`. Add partial unique indexes for active (`pending`/`approved`) email (on `lower(email)`), employee_id, and student_id_number.
- `account_approvals`: `id`, `request_id` FK, `reviewer_id` FK `profiles`, `decision` check (`approved`,`rejected`), `notes`, `created_at`.

RLS: enable **and force** RLS on all three new tables. Only policy: `registration_requests` select-own (`user_id = auth.uid()` for `authenticated`). No client insert/update/delete; no client policies on `teacher_invites` or `account_approvals`. All writes go through service-role server actions.

## Validation
Create `src/lib/validations/registration.ts` with two schemas, both `.strict()` so a client-supplied `role` field **fails** validation:
- `teacherRegistrationSchema`: `fullName`, `employeeId`, `email`, `department`, `phone`, `password`, `confirmPassword`, `inviteToken`.
- `studentRegistrationSchema`: `fullName`, `studentIdNumber` (USN), `email`, `department`, `classSection`, `semester`, `phone`, `password`, `confirmPassword`.

Normalize email lowercase, IDs uppercase, phone trimmed. Email valid/max 254. Phone regex `^\+?[0-9][0-9\s-]{5,18}$`. Password 10–128 with lower/upper/digit/symbol; confirm must match. Add schemas for approval/rejection/invite actions.

## Server actions
Use `"use server"` actions returning the existing `ActionResult` shape. Extend the error type with optional `fieldErrors?: Record<string,string>`.

- `registerStudentAction` (public + rate limit): validate, enforce optional `ALLOWED_EMAIL_DOMAINS`, duplicate-check `profiles` and `registration_requests` (email, USN), create auth user via `admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } })`, insert request with `requested_role: "student"` hard-coded, roll back the auth user on insert failure.
- `registerTeacherAction` (public + rate limit + invite): hash token, validate invite exists/unused/unexpired/**email matches**, duplicate-check, create auth user, insert request with `requested_role: "teacher"` + `invite_id`, atomically claim invite (`used_at`), roll back if already used.
- Approval actions (`requireTeacherGuard`): `listRegistrationRequestsAction`, `listTeacherInvitesAction`, `approveStudentRegistrationAction` (claim request atomically, insert student profile, optionally insert `class_enrollments`, audit), `approveTeacherRegistrationAction` (insert teacher profile, audit), `rejectRegistrationAction` (set rejected + reason + audit), `createTeacherInviteAction` (hash token, insert, email via Resend wrapper, return invite URL + email status), `revokeTeacherInviteAction`.
- On approval failure revert the request to `pending`. Map Postgres `23505` to field-specific duplicate messages. Never expose raw SQL/stack traces.

## Security rules (non-negotiable)
- Never trust a client-supplied role; role is implied by which action runs and hard-coded at approval.
- Pending users get no profile → existing RLS denies all protected data.
- Service-role key stays server-only; never `NEXT_PUBLIC_`.
- Invite tokens: high-entropy, hashed at rest, single-use, expiring (~72h), email-bound.
- Preserve existing triggers/policies; do not weaken authorization.

## UI / routes
- `/register`: public page with Teacher/Student tabs. If `?invite=<token>&email=<email>` is present, default to Teacher, lock email, require the token. With no invite, Teacher tab shows "Faculty invitation required." Reuse existing UI primitives (Card, Tabs, Input, Label, Button, Alert, Badge, Select, Dialog, Checkbox, Textarea).
- `/pending`: authenticated status page showing pending/rejected/approved status, submitted role/email/ID, rejection reason, refresh, sign out. Redirect approved users to their dashboard.
- `/teacher/approvals`: teacher-guarded page with pending requests table (approve/reject; class-picker dialog for students) and a faculty invites tab (invite dialog with copyable link, revoke).
- Forms show inline field errors and a top-level alert; success screen says registration is pending approval.

## Auth/routing integration
- `login-form.tsx`: after sign-in, if a profile exists keep the existing role-tab check + redirect. If no profile, query the user's `registration_requests` row: pending/rejected → `router.replace("/pending")`; none → sign out + "not provisioned" message. Add a "Create an account" link to `/register`.
- `proxy.ts`: when no profile, query `registration_requests.status`; pending/rejected → redirect `/`, `/login`, and protected paths to `/pending`; otherwise keep existing behavior. Approved users keep existing role redirects and are redirected away from `/pending`.
- `requireAuth` in `src/lib/auth/session.ts`: if no profile but a pending/rejected request exists → redirect `/pending`; else `/login`.
- Extend `getAuthenticatedProfile` to select the new columns but **fall back to the old column set** if the new columns/migration are missing, so login never breaks before the migration is applied.
- Keep `/pending` and `/register` as `force-dynamic`.

## Navigation & types
- Add an "Approvals" teacher nav item (`/teacher/approvals`) with an appropriate icon.
- Update `src/types/database.ts` for the new columns/tables and `src/types/academic.ts` (`UserProfile` new fields, `RegistrationRequestSummary`, `TeacherInviteSummary`, `RegistrationStatus`).

## Emails, env, docs
- Reuse `src/lib/email/resend.ts`; add a teacher-invite email template. A send failure must not fail invite creation — return the link.
- Add `ALLOWED_EMAIL_DOMAINS` (optional, comma-separated) to `.env.example`; document that `SUPABASE_SERVICE_ROLE_KEY` is required.
- Update `docs/supabase-setup.md` and `docs/deployment-checklist.md`: 6 migrations, 13 tables, public sign-up stays disabled, registration/approval smoke checks.
- Add `scripts/provision-teacher.ts` + `npm run provision:teacher` for the trusted first-teacher bootstrap (service role, reads `.env.local`, creates/updates a teacher profile). Keep `scripts/seed-dev.ts` working.

## Files to create
Migration, `src/lib/validations/registration.ts`, `src/lib/security/invite-token.ts`, `src/lib/rate-limit.ts`, `src/lib/actions/registration.ts`, `src/lib/actions/approvals.ts`, register form(s) + success + pending-status components under `src/components/auth/`, approvals manager + invite dialog under `src/components/teacher/approvals/`, pages `src/app/register/page.tsx`, `src/app/pending/page.tsx`, `src/app/(teacher)/teacher/approvals/page.tsx`, `scripts/provision-teacher.ts`, and tests.

## Implementation sequence
1. Migration + types.
2. Validation layer.
3. Registration server actions (student, teacher/invite, duplicates, rollback, rate limit).
4. Session/proxy/login integration + `/pending`.
5. Approval actions + `/teacher/approvals` UI + audit + invites.
6. Invite email + bootstrap script.
7. Docs/env.
8. Tests.

## Tests & acceptance criteria
Add unit tests for Zod schemas (valid/invalid, password mismatch/complexity, strict rejection of `role`, ID/email normalization) and invite token hashing. Ensure existing tests still pass.

Done when:
- `/register` has Teacher and Student tabs with all requested fields and exact validation.
- Duplicate email/Employee ID/USN are blocked with clear messages.
- Client role is never trusted; students cannot gain teacher access.
- Teacher signup requires a valid invite; approval is by a teacher via guarded actions and is audited.
- Pending/rejected users can sign in but only reach `/pending` and cannot access attendance data (RLS + routing).
- Approved users redirect to `/teacher` or `/student`.
- Existing login, dashboards, schema, and RLS still work; service-role key never reaches the browser.
- `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` all pass.

**Deployment note:** apply the new migration before or together with the code — the app depends on the new `profiles` columns and tables. The registration/approval actions require a real `SUPABASE_SERVICE_ROLE_KEY` (the placeholder value returns a configuration error).
