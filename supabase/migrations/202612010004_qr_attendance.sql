-- Phase 5: QR Attendance Tokens & Atomic Student Check-In RPC

alter table public.attendance_records
  add column if not exists source text not null default 'manual' check (source in ('manual', 'qr')),
  add column if not exists checked_in_at timestamptz;

create table if not exists public.attendance_qr_tokens (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  token_hash text not null unique,
  created_by uuid not null references public.profiles(id) on delete restrict,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_attendance_qr_tokens_session
  on public.attendance_qr_tokens (session_id);
create index if not exists idx_attendance_qr_tokens_expires
  on public.attendance_qr_tokens (expires_at);

-- Automatically revoke active QR tokens whenever a session is closed/completed
create or replace function public.revoke_qr_tokens_on_session_close()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    update public.attendance_qr_tokens
      set revoked_at = coalesce(revoked_at, now())
    where session_id = new.id
      and revoked_at is null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_revoke_qr_on_close on public.attendance_sessions;
create trigger trg_revoke_qr_on_close
  after update on public.attendance_sessions
  for each row
  execute function public.revoke_qr_tokens_on_session_close();

-- RLS on attendance_qr_tokens: Teachers manage tokens; Students have zero direct table access
alter table public.attendance_qr_tokens enable row level security;
alter table public.attendance_qr_tokens force row level security;

drop policy if exists "attendance_qr_tokens_teacher_select" on public.attendance_qr_tokens;
create policy "attendance_qr_tokens_teacher_select"
  on public.attendance_qr_tokens
  for select
  to authenticated
  using (public.current_user_role() = 'teacher');

drop policy if exists "attendance_qr_tokens_teacher_insert" on public.attendance_qr_tokens;
create policy "attendance_qr_tokens_teacher_insert"
  on public.attendance_qr_tokens
  for insert
  to authenticated
  with check (public.current_user_role() = 'teacher');

drop policy if exists "attendance_qr_tokens_teacher_update" on public.attendance_qr_tokens;
create policy "attendance_qr_tokens_teacher_update"
  on public.attendance_qr_tokens
  for update
  to authenticated
  using (public.current_user_role() = 'teacher')
  with check (public.current_user_role() = 'teacher');

-- Atomic check-in RPC: validates authenticated student, token validity, expiry,
-- session status, enrollment, and uniqueness in a single DB transaction.
create or replace function public.submit_qr_attendance(p_token_hash text)
returns table (
  record_id uuid,
  session_id uuid,
  class_name text,
  subject_name text,
  session_date date,
  checked_in_at timestamptz,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_token public.attendance_qr_tokens%rowtype;
  v_session public.attendance_sessions%rowtype;
  v_class_name text;
  v_subject_name text;
  v_enrolled boolean;
  v_record_id uuid;
  v_now timestamptz := now();
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  select role into v_role from public.profiles where id = v_uid;
  if v_role is distinct from 'student' then
    raise exception 'UNAUTHORIZED_ROLE' using errcode = '42501';
  end if;

  select * into v_token
  from public.attendance_qr_tokens
  where token_hash = p_token_hash
  for share;

  if not found then
    raise exception 'INVALID_TOKEN' using errcode = 'P0002';
  end if;

  if v_token.revoked_at is not null then
    raise exception 'TOKEN_REVOKED' using errcode = 'P0001';
  end if;

  if v_token.expires_at <= v_now then
    raise exception 'TOKEN_EXPIRED' using errcode = 'P0001';
  end if;

  select * into v_session
  from public.attendance_sessions
  where id = v_token.session_id
  for share;

  if not found or v_session.status <> 'open' then
    raise exception 'SESSION_CLOSED' using errcode = 'P0001';
  end if;

  select exists (
    select 1
    from public.class_enrollments ce
    where ce.class_id = v_session.class_id
      and ce.student_id = v_uid
  ) into v_enrolled;

  if not v_enrolled then
    raise exception 'NOT_ENROLLED' using errcode = '42501';
  end if;

  begin
    insert into public.attendance_records (
      session_id,
      student_id,
      status,
      source,
      marked_by,
      checked_in_at
    )
    values (
      v_session.id,
      v_uid,
      'present',
      'qr',
      v_uid,
      v_now
    )
    returning id into v_record_id;
  exception
    when unique_violation then
      raise exception 'DUPLICATE_CHECKIN' using errcode = '23505';
  end;

  select c.name into v_class_name from public.classes c where c.id = v_session.class_id;
  select s.name into v_subject_name from public.subjects s where s.id = v_session.subject_id;

  return query
  select
    v_record_id,
    v_session.id,
    coalesce(v_class_name, 'Class'),
    coalesce(v_subject_name, 'Subject'),
    v_session.session_date,
    v_now,
    'present'::text;
end;
$$;

revoke all on function public.submit_qr_attendance(text) from public;
grant execute on function public.submit_qr_attendance(text) to authenticated;
