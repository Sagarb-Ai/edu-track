-- Phase 4: Manual Attendance Sessions, Records, Server Calculations & RLS

create table if not exists public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  session_date date not null default current_date,
  topic text,
  status text not null default 'open' check (status in ('open', 'completed')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_attendance_sessions_class_subject
  on public.attendance_sessions (class_id, subject_id);
create index if not exists idx_attendance_sessions_status_date
  on public.attendance_sessions (status, session_date desc);

drop trigger if exists trg_attendance_sessions_updated_at on public.attendance_sessions;
create trigger trg_attendance_sessions_updated_at
  before update on public.attendance_sessions
  for each row
  execute function public.set_updated_at();

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('present', 'absent')),
  marked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_records_unique_session_student unique (session_id, student_id)
);

create index if not exists idx_attendance_records_student on public.attendance_records (student_id);
create index if not exists idx_attendance_records_session on public.attendance_records (session_id);

drop trigger if exists trg_attendance_records_updated_at on public.attendance_records;
create trigger trg_attendance_records_updated_at
  before update on public.attendance_records
  for each row
  execute function public.set_updated_at();

-- Ensure attendance_sessions.teacher_id is a teacher and closed_at is stamped on completion
create or replace function public.validate_attendance_session_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where id = new.teacher_id;
  if v_role is distinct from 'teacher' then
    raise exception 'Attendance session owner must be a teacher'
      using errcode = '23514';
  end if;

  if new.status = 'completed' and new.closed_at is null then
    new.closed_at = now();
  elsif new.status = 'open' then
    new.closed_at = null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_attendance_session on public.attendance_sessions;
create trigger trg_validate_attendance_session
  before insert or update on public.attendance_sessions
  for each row
  execute function public.validate_attendance_session_integrity();

-- Ensure attendance_records.student_id is enrolled in the session's class
create or replace function public.validate_attendance_record_enrollment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_class_id uuid;
  v_enrolled boolean;
begin
  select class_id into v_class_id
  from public.attendance_sessions
  where id = new.session_id;

  if v_class_id is null then
    raise exception 'Attendance session does not exist'
      using errcode = '23503';
  end if;

  select exists (
    select 1
    from public.class_enrollments ce
    join public.profiles p on p.id = ce.student_id
    where ce.class_id = v_class_id
      and ce.student_id = new.student_id
      and p.role = 'student'
  ) into v_enrolled;

  if not v_enrolled then
    raise exception 'Student is not enrolled in the class for this attendance session'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_attendance_record on public.attendance_records;
create trigger trg_validate_attendance_record
  before insert or update on public.attendance_records
  for each row
  execute function public.validate_attendance_record_enrollment();

-- Enable & force RLS
alter table public.attendance_sessions enable row level security;
alter table public.attendance_sessions force row level security;
alter table public.attendance_records enable row level security;
alter table public.attendance_records force row level security;

-- Attendance Sessions RLS
drop policy if exists "attendance_sessions_teacher_all" on public.attendance_sessions;
create policy "attendance_sessions_teacher_all"
  on public.attendance_sessions
  for all
  to authenticated
  using (public.current_user_role() = 'teacher')
  with check (public.current_user_role() = 'teacher');

drop policy if exists "attendance_sessions_student_select_enrolled" on public.attendance_sessions;
create policy "attendance_sessions_student_select_enrolled"
  on public.attendance_sessions
  for select
  to authenticated
  using (
    public.current_user_role() = 'student'
    and exists (
      select 1
      from public.class_enrollments ce
      where ce.class_id = attendance_sessions.class_id
        and ce.student_id = auth.uid()
    )
  );

-- Attendance Records RLS (students can ONLY read their own records, never insert/update/delete directly)
drop policy if exists "attendance_records_teacher_all" on public.attendance_records;
create policy "attendance_records_teacher_all"
  on public.attendance_records
  for all
  to authenticated
  using (public.current_user_role() = 'teacher')
  with check (public.current_user_role() = 'teacher');

drop policy if exists "attendance_records_student_select_own" on public.attendance_records;
create policy "attendance_records_student_select_own"
  on public.attendance_records
  for select
  to authenticated
  using (
    public.current_user_role() = 'student'
    and student_id = auth.uid()
  );
