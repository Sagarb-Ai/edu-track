import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { AuthGuardError, requireTeacherGuard } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  encodeQrPayload,
  generateQrSecretToken,
  hashQrToken,
  QR_TOKEN_TTL_SECONDS,
} from "@/lib/attendance/qr-token";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireTeacherGuard();
    const { sessionId } = await context.params;
    const parsedId = z.string().uuid().safeParse(sessionId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();

    const [{ data: session, error: sessErr }, { data: tokens, error: tokErr }] =
      await Promise.all([
        supabase
          .from("attendance_sessions")
          .select("id, class_id, status")
          .eq("id", parsedId.data)
          .maybeSingle(),
        supabase
          .from("attendance_qr_tokens")
          .select("expires_at, revoked_at, created_at")
          .eq("session_id", parsedId.data)
          .is("revoked_at", null)
          .order("created_at", { ascending: false })
          .limit(1),
      ]);

    if (sessErr) return NextResponse.json({ error: sessErr.message }, { status: 400 });
    if (tokErr) return NextResponse.json({ error: tokErr.message }, { status: 400 });
    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const [{ data: enrollments }, { data: records }] = await Promise.all([
      supabase
        .from("class_enrollments")
        .select(
          "student_id, profiles!class_enrollments_student_id_fkey(id, full_name, student_id_number)",
        )
        .eq("class_id", session.class_id),
      supabase
        .from("attendance_records")
        .select("student_id, status, source, checked_in_at")
        .eq("session_id", session.id),
    ]);

    const recordMap = new Map(
      (records ?? []).map((r) => [r.student_id, r]),
    );

    const roster = (enrollments ?? [])
      .map((row) => {
        const stu = row.profiles as unknown as {
          id: string;
          full_name: string;
          student_id_number: string | null;
        } | null;
        if (!stu) return null;
        const rec = recordMap.get(stu.id);
        return {
          studentId: stu.id,
          fullName: stu.full_name,
          studentIdNumber: stu.student_id_number,
          status: rec?.status ?? null,
          source: rec?.source ?? null,
          checkedInAt: rec?.checked_in_at ?? null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    const activeToken = tokens?.[0] ?? null;

    return NextResponse.json({
      sessionStatus: session.status,
      activeExpiresAt: activeToken?.expires_at ?? null,
      checkedInQrCount: roster.filter((r) => r.source === "qr").length,
      roster,
    });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to load QR session status." },
      { status: 500 },
    );
  }
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const teacher = await requireTeacherGuard();
    const { sessionId } = await context.params;
    const parsedId = z.string().uuid().safeParse(sessionId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();

    const { data: session, error: sessErr } = await supabase
      .from("attendance_sessions")
      .select("id, status")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (sessErr) return NextResponse.json({ error: sessErr.message }, { status: 400 });
    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }
    if (session.status !== "open") {
      return NextResponse.json(
        { error: "Cannot generate a QR code for a closed session." },
        { status: 410 },
      );
    }

    // Revoke any previous active tokens for this session
    await supabase
      .from("attendance_qr_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("session_id", session.id)
      .is("revoked_at", null);

    // Generate cryptographically random secret token and store only its SHA-256 hash
    const rawToken = generateQrSecretToken();
    const tokenHash = hashQrToken(rawToken);
    const expiresAt = new Date(
      Date.now() + QR_TOKEN_TTL_SECONDS * 1000,
    ).toISOString();

    const { error: insertErr } = await supabase
      .from("attendance_qr_tokens")
      .insert({
        session_id: session.id,
        token_hash: tokenHash,
        created_by: teacher.id,
        expires_at: expiresAt,
      });

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    const payload = encodeQrPayload(rawToken);
    const qrDataUrl = await QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
    });

    return NextResponse.json({
      sessionId: session.id,
      qrDataUrl,
      expiresAt,
      ttlSeconds: QR_TOKEN_TTL_SECONDS,
    });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Failed to generate QR check-in code." },
      { status: 500 },
    );
  }
}
