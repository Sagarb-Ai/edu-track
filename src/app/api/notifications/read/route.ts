import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedProfile } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const markReadSchema = z.object({
  notificationId: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success || (!parsed.data.notificationId && !parsed.data.markAll)) {
    return NextResponse.json(
      { error: "Specify notificationId or markAll=true." },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();

  let query = supabase
    .from("notifications")
    .update({ is_read: true, read_at: now })
    .eq("recipient_id", profile.id)
    .eq("is_read", false);

  if (parsed.data.notificationId) {
    query = query.eq("id", parsed.data.notificationId);
  }

  const { error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
