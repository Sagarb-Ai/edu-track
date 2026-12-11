import { NextResponse } from "next/server";
import { getAuthenticatedProfile } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { NotificationItem } from "@/types/academic";

export async function GET() {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, recipient_id, type, title, message, related_student_id, related_subject_id, is_read, read_at, created_at",
    )
    .eq("recipient_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(25);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const notifications: NotificationItem[] = (data ?? []).map((n) => ({
    id: n.id,
    recipientId: n.recipient_id,
    type: n.type,
    title: n.title,
    message: n.message,
    relatedStudentId: n.related_student_id,
    relatedSubjectId: n.related_subject_id,
    isRead: n.is_read,
    readAt: n.read_at,
    createdAt: n.created_at,
  }));

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return NextResponse.json({ notifications, unreadCount });
}
