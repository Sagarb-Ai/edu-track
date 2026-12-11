-- Phase 6: In-App Notifications, Email Delivery Logs & Cooldown Deduplication

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('low_attendance_student', 'low_attendance_teacher', 'system')),
  title text not null,
  message text not null,
  related_student_id uuid references public.profiles(id) on delete cascade,
  related_subject_id uuid references public.subjects(id) on delete cascade,
  dedupe_key text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient_created
  on public.notifications (recipient_id, created_at desc);

create unique index if not exists notifications_unique_dedupe
  on public.notifications (recipient_id, dedupe_key)
  where dedupe_key is not null;

-- Prevent recipients from mutating anything other than is_read & read_at
create or replace function public.protect_notification_immutable_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or current_user = 'postgres' then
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

drop trigger if exists trg_protect_notification_fields on public.notifications;
create trigger trg_protect_notification_fields
  before update on public.notifications
  for each row
  execute function public.protect_notification_immutable_fields();

create table if not exists public.notification_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  channel text not null check (channel in ('in_app', 'email')),
  alert_scope text not null,
  cooldown_bucket text not null,
  status text not null check (status in ('sent', 'failed')),
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now()
);

create unique index if not exists delivery_logs_cooldown_unique
  on public.notification_delivery_logs (recipient_id, channel, alert_scope, cooldown_bucket)
  where status = 'sent';

alter table public.notifications enable row level security;
alter table public.notifications force row level security;
alter table public.notification_delivery_logs enable row level security;
alter table public.notification_delivery_logs force row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications
  for select
  to authenticated
  using (recipient_id = auth.uid());

drop policy if exists "notifications_update_own_read" on public.notifications;
create policy "notifications_update_own_read"
  on public.notifications
  for update
  to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- No direct client policies on notification_delivery_logs (server/service_role only)
