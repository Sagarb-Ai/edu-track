-- Phase 3: Academic Management (Classes, Subjects, Enrollments & Teacher Assignments)

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  academic_year text not null,
  semester text not null,
  description text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_classes_updated_at on public.classes;
create trigger trg_classes_updated_at
  before update on public.classes
  for each row
  execute function public.set_updated_at();

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  class_id uuid references public.classes(id) on delete set null,
  credits integer not null default 3 check (credits between 1 and 12),
  description text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subjects_class_id on public.subjects (class_id);

drop trigger if exists trg_subjects_updated_at on public.subjects;
create trigger trg_subjects_updated_at
  before update on public.subjects
  for each row
  execute function public.set_updated_at();

create table if not exists public.class_enrollments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint class_enrollments_unique unique (class_id, student_id)
);

create index if not exists idx_class_enrollments_student on public.class_enrollments (student_id);
create index if not exists idx_class_enrollments_class on public.class_enrollments (class_id);

create table if not exists public.subject_teachers (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint subject_teachers_unique unique (subject_id, teacher_id)
);

create index if not exists idx_subject_teachers_teacher on public.subject_teachers (teacher_id);
create index if not exists idx_subject_teachers_subject on public.subject_teachers (subject_id);

-- Validate enrollment role = 'student'
create or replace function public.validate_enrollment_student_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where id = new.student_id;
  if v_role is distinct from 'student' then
    raise exception 'Only student profiles may be enrolled in a class'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_enrollment_student on public.class_enrollments;
create trigger trg_validate_enrollment_student
  before insert or update on public.class_enrollments
  for each row
  execute function public.validate_enrollment_student_role();

-- Validate assignment role = 'teacher'
create or replace function public.validate_subject_teacher_role()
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
    raise exception 'Only teacher profiles may be assigned to a subject'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_subject_teacher on public.subject_teachers;
create trigger trg_validate_subject_teacher
  before insert or update on public.subject_teachers
  for each row
  execute function public.validate_subject_teacher_role();

-- Safe read-only helper for students to view assigned teacher names/departments on their subjects
create or replace function public.get_teachers_for_student()
returns table (
  subject_id uuid,
  teacher_id uuid,
  full_name text,
  department text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    st.subject_id,
    p.id as teacher_id,
    p.full_name,
    p.department
  from public.subject_teachers st
  join public.subjects s on s.id = st.subject_id
  join public.class_enrollments ce on ce.class_id = s.class_id
  join public.profiles p on p.id = st.teacher_id
  where ce.student_id = auth.uid()
    and p.role = 'teacher';
$$;

revoke all on function public.get_teachers_for_student() from public;
grant execute on function public.get_teachers_for_student() to authenticated;

-- Enable & force RLS on all Phase 3 tables
alter table public.classes enable row level security;
alter table public.classes force row level security;
alter table public.subjects enable row level security;
alter table public.subjects force row level security;
alter table public.class_enrollments enable row level security;
alter table public.class_enrollments force row level security;
alter table public.subject_teachers enable row level security;
alter table public.subject_teachers force row level security;

-- Classes policies
drop policy if exists "classes_teacher_all" on public.classes;
create policy "classes_teacher_all"
  on public.classes
  for all
  to authenticated
  using (public.current_user_role() = 'teacher')
  with check (public.current_user_role() = 'teacher');

drop policy if exists "classes_student_select_enrolled" on public.classes;
create policy "classes_student_select_enrolled"
  on public.classes
  for select
  to authenticated
  using (
    public.current_user_role() = 'student'
    and exists (
      select 1
      from public.class_enrollments ce
      where ce.class_id = classes.id
        and ce.student_id = auth.uid()
    )
  );

-- Subjects policies
drop policy if exists "subjects_teacher_all" on public.subjects;
create policy "subjects_teacher_all"
  on public.subjects
  for all
  to authenticated
  using (public.current_user_role() = 'teacher')
  with check (public.current_user_role() = 'teacher');

drop policy if exists "subjects_student_select_enrolled" on public.subjects;
create policy "subjects_student_select_enrolled"
  on public.subjects
  for select
  to authenticated
  using (
    public.current_user_role() = 'student'
    and exists (
      select 1
      from public.class_enrollments ce
      where ce.class_id = subjects.class_id
        and ce.student_id = auth.uid()
    )
  );

-- Class enrollments policies
drop policy if exists "class_enrollments_teacher_all" on public.class_enrollments;
create policy "class_enrollments_teacher_all"
  on public.class_enrollments
  for all
  to authenticated
  using (public.current_user_role() = 'teacher')
  with check (public.current_user_role() = 'teacher');

drop policy if exists "class_enrollments_student_select_own" on public.class_enrollments;
create policy "class_enrollments_student_select_own"
  on public.class_enrollments
  for select
  to authenticated
  using (
    public.current_user_role() = 'student'
    and student_id = auth.uid()
  );

-- Subject teachers policies
drop policy if exists "subject_teachers_teacher_all" on public.subject_teachers;
create policy "subject_teachers_teacher_all"
  on public.subject_teachers
  for all
  to authenticated
  using (public.current_user_role() = 'teacher')
  with check (public.current_user_role() = 'teacher');

drop policy if exists "subject_teachers_student_select_enrolled" on public.subject_teachers;
create policy "subject_teachers_student_select_enrolled"
  on public.subject_teachers
  for select
  to authenticated
  using (
    public.current_user_role() = 'student'
    and exists (
      select 1
      from public.subjects s
      join public.class_enrollments ce on ce.class_id = s.class_id
      where s.id = subject_teachers.subject_id
        and ce.student_id = auth.uid()
    )
  );
