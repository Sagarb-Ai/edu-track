-- Phase 2: User Profiles, Role Management & Strict RLS
-- Strictly allows only 'teacher' and 'student' roles (no admin role).

create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null check (role in ('teacher', 'student')),
  student_id_number text unique,
  department text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_profiles_department on public.profiles (department);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- Helper function to check current authenticated user's role without RLS recursion
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
  limit 1;
$$;

revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

-- Prevent students or non-service users from altering protected profile columns or role
create or replace function public.prevent_protected_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_role text;
begin
  -- Service role / postgres superuser migrations bypass auth.uid() restriction
  if auth.role() = 'service_role' or current_user = 'postgres' then
    return new;
  end if;

  select role into v_caller_role from public.profiles where id = auth.uid();

  -- Students cannot modify any profile data (including their own role or protected fields)
  if v_caller_role is distinct from 'teacher' then
    raise exception 'Insufficient privileges: students cannot modify profile records'
      using errcode = '42501';
  end if;

  -- Even teachers cannot elevate a student to teacher or change primary identity columns via client update
  if old.role = 'student' and new.role <> 'student' then
    raise exception 'Role escalation is not permitted'
      using errcode = '42501';
  end if;

  if new.id is distinct from old.id then
    raise exception 'Profile ID cannot be modified'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_protect_fields on public.profiles;
create trigger trg_profiles_protect_fields
  before update on public.profiles
  for each row
  execute function public.prevent_protected_profile_changes();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- Policy 1: Any authenticated user can read ONLY their own profile
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Policy 2: Teachers can read student profiles (and teacher directory via dedicated safe function in Phase 3)
drop policy if exists "profiles_select_teacher_students" on public.profiles;
create policy "profiles_select_teacher_students"
  on public.profiles
  for select
  to authenticated
  using (
    public.current_user_role() = 'teacher'
    and role = 'student'
  );

-- Policy 3: Teachers can read other teacher profiles for subject assignment
drop policy if exists "profiles_select_teacher_peers" on public.profiles;
create policy "profiles_select_teacher_peers"
  on public.profiles
  for select
  to authenticated
  using (
    public.current_user_role() = 'teacher'
    and role = 'teacher'
  );

-- Policy 4: Only teachers may provision student profiles (never teachers/admins, never self-registration)
drop policy if exists "profiles_insert_teacher_students" on public.profiles;
create policy "profiles_insert_teacher_students"
  on public.profiles
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'teacher'
    and role = 'student'
  );

-- Policy 5: Only teachers may update student profiles
drop policy if exists "profiles_update_teacher_students" on public.profiles;
create policy "profiles_update_teacher_students"
  on public.profiles
  for update
  to authenticated
  using (
    public.current_user_role() = 'teacher'
    and role = 'student'
  )
  with check (
    public.current_user_role() = 'teacher'
    and role = 'student'
  );

-- Policy 6: Only teachers may delete student profiles (auth user cleanup occurs server-side)
drop policy if exists "profiles_delete_teacher_students" on public.profiles;
create policy "profiles_delete_teacher_students"
  on public.profiles
  for delete
  to authenticated
  using (
    public.current_user_role() = 'teacher'
    and role = 'student'
  );
