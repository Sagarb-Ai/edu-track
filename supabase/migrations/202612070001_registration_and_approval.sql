-- Phase 7: Self-service registration, teacher invitations & approval workflow
--
-- Design notes:
--  * `profiles` remains the single authorization source. Pending applicants do
--    NOT receive a profiles row, so existing RLS (which relies on
--    public.current_user_role()) denies them access until approval.
--  * All writes to the new tables are performed by trusted server actions using
--    the service-role key. Clients may only read their own registration request.
--  * Supabase public sign-up must remain disabled; auth users are created by the
--    server-side Admin API inside the registration server actions.

-- ---------------------------------------------------------------------------
-- 1. Additive, role-specific profile columns
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists employee_id text,
  add column if not exists phone text,
  add column if not exists semester text,
  add column if not exists class_section text;

create unique index if not exists profiles_employee_id_key
  on public.profiles (employee_id)
  where employee_id is not null;

-- ---------------------------------------------------------------------------
-- 2. Teacher invitations (invite-only teacher onboarding)
-- ---------------------------------------------------------------------------
create table if not exists public.teacher_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  token_hash text not null unique,
  department text,
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_teacher_invites_email
  on public.teacher_invites (lower(email));
create index if not exists idx_teacher_invites_expires
  on public.teacher_invites (expires_at);

-- ---------------------------------------------------------------------------
-- 3. Pending registration requests (one per auth user)
-- ---------------------------------------------------------------------------
create table if not exists public.registration_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  requested_role text not null check (requested_role in ('teacher', 'student')),
  employee_id text,
  student_id_number text,
  department text,
  phone text,
  class_section text,
  semester text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  invite_id uuid references public.teacher_invites(id) on delete set null,
  rejection_reason text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Only one active (pending or approved) request per email / institutional ID.
create unique index if not exists registration_requests_active_email
  on public.registration_requests (lower(email))
  where status in ('pending', 'approved');
create unique index if not exists registration_requests_active_employee
  on public.registration_requests (employee_id)
  where employee_id is not null and status in ('pending', 'approved');
create unique index if not exists registration_requests_active_student
  on public.registration_requests (student_id_number)
  where student_id_number is not null and status in ('pending', 'approved');

create index if not exists idx_registration_requests_status
  on public.registration_requests (status, created_at);

drop trigger if exists trg_registration_requests_updated_at
  on public.registration_requests;
create trigger trg_registration_requests_updated_at
  before update on public.registration_requests
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Approval audit trail
-- ---------------------------------------------------------------------------
create table if not exists public.account_approvals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.registration_requests(id) on delete cascade,
  reviewer_id uuid references public.profiles(id) on delete set null,
  decision text not null check (decision in ('approved', 'rejected')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_account_approvals_request
  on public.account_approvals (request_id);

-- ---------------------------------------------------------------------------
-- 5. RLS
-- ---------------------------------------------------------------------------
alter table public.teacher_invites enable row level security;
alter table public.teacher_invites force row level security;

alter table public.registration_requests enable row level security;
alter table public.registration_requests force row level security;

alter table public.account_approvals enable row level security;
alter table public.account_approvals force row level security;

-- Applicants may read only their own request (to render the pending page).
drop policy if exists "registration_requests_select_own" on public.registration_requests;
create policy "registration_requests_select_own"
  on public.registration_requests
  for select
  to authenticated
  using (user_id = auth.uid());

-- No client policies on teacher_invites or account_approvals: service role only.
