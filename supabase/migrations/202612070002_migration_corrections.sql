-- Phase 8: Additive Supabase Migration Corrections
--
-- Preserves all six existing migration files and corrects issues identified
-- across schema constraints, PostgREST upsert compatibility, and SECURITY
-- DEFINER trigger guards:
--  1. Pin `search_path = public` on `public.set_updated_at()`.
--  2. Fix `SECURITY DEFINER` privilege-check bypass in
--     `public.prevent_protected_profile_changes()` (`current_user` inside a
--     SECURITY DEFINER function is the function owner `'postgres'`, not the
--     caller; check `auth.uid() is null and session_user in (...)` instead).
--  3. Replace the partial unique index `notifications_unique_dedupe` with a
--     non-partial unique index on `(recipient_id, dedupe_key)` so PostgREST
--     `ON CONFLICT (recipient_id, dedupe_key) DO NOTHING` succeeds instead of
--     failing with SQLSTATE 42P10 (PostgreSQL still permits multiple NULL
--     `dedupe_key` values per recipient).
--  4. Fix the identical `SECURITY DEFINER` `current_user = 'postgres'` bypass
--     in `public.protect_notification_immutable_fields()`.

-- ---------------------------------------------------------------------------
-- 1. Pin search_path on set_updated_at()
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Fix SECURITY DEFINER bypass in prevent_protected_profile_changes()
-- ---------------------------------------------------------------------------
create or replace function public.prevent_protected_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_role text;
begin
  -- Allow service_role requests and direct superuser/migration sessions
  -- without a JWT subject. Never check `current_user = 'postgres'` inside a
  -- SECURITY DEFINER function because current_user always resolves to the owner.
  if coalesce(auth.role(), '') = 'service_role'
     or (auth.uid() is null and session_user in ('postgres', 'supabase_admin')) then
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

-- ---------------------------------------------------------------------------
-- 3. Fix notifications_unique_dedupe for ON CONFLICT (recipient_id, dedupe_key)
-- ---------------------------------------------------------------------------
drop index if exists public.notifications_unique_dedupe;
create unique index if not exists notifications_unique_dedupe
  on public.notifications (recipient_id, dedupe_key);

-- ---------------------------------------------------------------------------
-- 4. Fix SECURITY DEFINER bypass in protect_notification_immutable_fields()
-- ---------------------------------------------------------------------------
create or replace function public.protect_notification_immutable_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role'
     or (auth.uid() is null and session_user in ('postgres', 'supabase_admin')) then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.recipient_id is distinct from old.recipient_id
     or new.type is distinct from old.type
     or new.title is distinct from old.title
     or new.message is distinct from old.message
     or new.related_student_id is distinct from old.related_student_id
     or new.related_subject_id is distinct from old.related_subject_id
     or new.dedupe_key is distinct from old.dedupe_key
     or new.created_at is distinct from old.created_at then
    raise exception 'Only notification read state may be updated'
      using errcode = '42501';
  end if;

  if new.is_read = true and old.is_read = false and new.read_at is null then
    new.read_at = now();
  end if;

  return new;
end;
$$;
