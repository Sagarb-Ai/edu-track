-- Phase 9: Server-Enforced Campus Geofencing for QR Attendance
--
-- Enforces physical campus presence inside Postgres inside the authoritative
-- SECURITY DEFINER RPC `public.submit_qr_attendance(...)` so direct PostgREST
-- calls cannot bypass Next.js route checks.

create table if not exists public.campus_geofences (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  radius_meters integer not null default 300 check (radius_meters > 0),
  max_accuracy_meters integer not null default 150 check (max_accuracy_meters > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_campus_geofences_updated_at on public.campus_geofences;
create trigger trg_campus_geofences_updated_at
  before update on public.campus_geofences
  for each row
  execute function public.set_updated_at();

-- Idempotent seed for K S School of Engineering and Management (KSSEM)
insert into public.campus_geofences (
  name,
  latitude,
  longitude,
  radius_meters,
  max_accuracy_meters,
  is_active
)
select
  'K S School of Engineering and Management',
  12.859314,
  77.542758,
  300,
  150,
  true
where not exists (
  select 1
  from public.campus_geofences
  where name = 'K S School of Engineering and Management'
);

-- Enable and force RLS with zero direct client policies; only the
-- SECURITY DEFINER RPC (running as function owner) reads this table.
alter table public.campus_geofences enable row level security;
alter table public.campus_geofences force row level security;

-- Nullable audit columns on attendance_records for QR check-in verification
alter table public.attendance_records
  add column if not exists check_in_latitude double precision,
  add column if not exists check_in_longitude double precision,
  add column if not exists check_in_accuracy_meters double precision,
  add column if not exists check_in_distance_meters double precision;

-- Drop legacy 1-arg signature before creating the 4-arg geofenced RPC to avoid overload
drop function if exists public.submit_qr_attendance(text);

create or replace function public.submit_qr_attendance(
  p_token_hash text,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision
)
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
  v_campus record;
  v_distance_meters double precision;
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

  if p_latitude is null or p_longitude is null or p_accuracy_meters is null then
    raise exception 'LOCATION_REQUIRED' using errcode = 'P0001';
  end if;

  -- Reject NaN, Infinity, out-of-range coordinates, or non-positive accuracy
  if not (p_latitude >= -90.0 and p_latitude <= 90.0)
     or not (p_longitude >= -180.0 and p_longitude <= 180.0)
     or not (p_accuracy_meters > 0.0 and p_accuracy_meters < 'Infinity'::double precision) then
    raise exception 'LOCATION_INVALID' using errcode = 'P0001';
  end if;

  -- Locate nearest active campus geofence using great-circle haversine distance
  select
    cg.id,
    cg.radius_meters,
    cg.max_accuracy_meters,
    (
      6371000.0 * 2.0 * atan2(
        sqrt(
          least(
            1.0,
            power(sin(radians(cg.latitude - p_latitude) / 2.0), 2)
            + cos(radians(p_latitude)) * cos(radians(cg.latitude))
            * power(sin(radians(cg.longitude - p_longitude) / 2.0), 2)
          )
        ),
        sqrt(
          greatest(
            0.0,
            1.0 - least(
              1.0,
              power(sin(radians(cg.latitude - p_latitude) / 2.0), 2)
              + cos(radians(p_latitude)) * cos(radians(cg.latitude))
              * power(sin(radians(cg.longitude - p_longitude) / 2.0), 2)
            )
          )
        )
      )
    ) as distance_meters
  into v_campus
  from public.campus_geofences cg
  where cg.is_active = true
  order by distance_meters asc
  limit 1;

  if not found then
    raise exception 'GEOFENCE_NOT_CONFIGURED' using errcode = 'P0001';
  end if;

  if p_accuracy_meters > v_campus.max_accuracy_meters then
    raise exception 'LOCATION_INACCURATE' using errcode = 'P0001';
  end if;

  v_distance_meters := v_campus.distance_meters;

  if v_distance_meters > v_campus.radius_meters then
    raise exception 'OUTSIDE_CAMPUS'
      using errcode = 'P0001',
            detail = round(v_distance_meters)::text;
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
      checked_in_at,
      check_in_latitude,
      check_in_longitude,
      check_in_accuracy_meters,
      check_in_distance_meters
    )
    values (
      v_session.id,
      v_uid,
      'present',
      'qr',
      v_uid,
      v_now,
      p_latitude,
      p_longitude,
      p_accuracy_meters,
      round(v_distance_meters::numeric, 2)::double precision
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

revoke all on function public.submit_qr_attendance(text, double precision, double precision, double precision) from public;
grant execute on function public.submit_qr_attendance(text, double precision, double precision, double precision) to authenticated;

notify pgrst, 'reload schema';
