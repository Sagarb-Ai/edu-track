"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherGuard } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  aggregateTeacherAttendanceStats,
  calculateAttendancePercentage,
  type RawRecordForCalculation,
  type RawSessionForCalculation,
} from "@/lib/attendance/calculations";
import {
  closeSessionSchema,
  createSessionSchema,
  saveAttendanceSchema,
  type CreateSessionInput,
  type SaveAttendanceInput,
} from "@/lib/validations/attendance";
import { dispatchLowAttendanceAlerts } from "@/lib/notifications/low-attendance-service";
import { toActionError, type ActionResult } from "./action-result";
import type {
  AttendanceSessionSummary,
  AttendanceSource,
  AttendanceStatus,
  TeacherDashboardOverview,
  WeeklyAttendancePoint,
} from "@/types/attendance";

export interface SessionMarkingSheet {
  session: {
    id: string;
    classId: string;
    className: string;
    classCode: string;
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    sessionDate: string;
    topic: string | null;
    status: "open" | "completed";
    closedAt: string | null;
  };
  students: Array<{
    studentId: string;
    fullName: string;
    email: string;
    studentIdNumber: string | null;
    status: AttendanceStatus | null;
    source: AttendanceSource | null;
    checkedInAt: string | null;
  }>;
}

export async function createAttendanceSessionAction(
  input: CreateSessionInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = createSessionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid attendance session payload.",
        status: 400,
      };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("attendance_sessions")
      .insert({
        class_id: parsed.data.classId,
        subject_id: parsed.data.subjectId,
        teacher_id: teacher.id,
        session_date: parsed.data.sessionDate,
        topic: parsed.data.topic || null,
        status: "open",
      })
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message, status: 400 };

    revalidatePath("/teacher");
    revalidatePath("/teacher/attendance");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function getSessionMarkingSheetAction(
  sessionId: string,
): Promise<ActionResult<SessionMarkingSheet>> {
  try {
    await requireTeacherGuard();
    const parsedId = z.string().uuid().safeParse(sessionId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid session ID.", status: 400 };
    }

    const supabase = await createSupabaseServerClient();
    const { data: sessionRow, error: sessErr } = await supabase
      .from("attendance_sessions")
      .select(
        "id, class_id, subject_id, session_date, topic, status, closed_at, classes(code, name), subjects(code, name)",
      )
      .eq("id", parsedId.data)
      .maybeSingle();

    if (sessErr) throw new Error(sessErr.message);
    if (!sessionRow) {
      return { ok: false, error: "Attendance session not found.", status: 404 };
    }

    const [{ data: enrollments, error: enrErr }, { data: records, error: recErr }] =
      await Promise.all([
        supabase
          .from("class_enrollments")
          .select(
            "student_id, profiles!class_enrollments_student_id_fkey(id, full_name, email, student_id_number)",
          )
          .eq("class_id", sessionRow.class_id),
        supabase
          .from("attendance_records")
          .select("student_id, status, source, checked_in_at")
          .eq("session_id", sessionRow.id),
      ]);

    if (enrErr) throw new Error(enrErr.message);
    if (recErr) throw new Error(recErr.message);

    const recordMap = new Map(
      (records ?? []).map((r) => [
        r.student_id,
        {
          status: r.status,
          source: r.source,
          checkedInAt: r.checked_in_at,
        },
      ]),
    );

    const students = (enrollments ?? [])
      .map((row) => {
        const stu = row.profiles as unknown as {
          id: string;
          full_name: string;
          email: string;
          student_id_number: string | null;
        } | null;
        if (!stu) return null;
        const rec = recordMap.get(stu.id);
        return {
          studentId: stu.id,
          fullName: stu.full_name,
          email: stu.email,
          studentIdNumber: stu.student_id_number,
          status: rec?.status ?? null,
          source: rec?.source ?? null,
          checkedInAt: rec?.checkedInAt ?? null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    const cls = sessionRow.classes as unknown as { code?: string; name?: string } | null;
    const subj = sessionRow.subjects as unknown as { code?: string; name?: string } | null;

    return {
      ok: true,
      data: {
        session: {
          id: sessionRow.id,
          classId: sessionRow.class_id,
          className: cls?.name ?? "Class",
          classCode: cls?.code ?? "CLS",
          subjectId: sessionRow.subject_id,
          subjectName: subj?.name ?? "Subject",
          subjectCode: subj?.code ?? "SUBJ",
          sessionDate: sessionRow.session_date,
          topic: sessionRow.topic,
          status: sessionRow.status,
          closedAt: sessionRow.closed_at,
        },
        students,
      },
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function saveAttendanceAction(
  input: SaveAttendanceInput,
): Promise<ActionResult<{ savedCount: number }>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = saveAttendanceSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid attendance records payload.",
        status: 400,
      };
    }

    const supabase = await createSupabaseServerClient();

    const { data: session, error: sessErr } = await supabase
      .from("attendance_sessions")
      .select("id, class_id")
      .eq("id", parsed.data.sessionId)
      .maybeSingle();

    if (sessErr) throw new Error(sessErr.message);
    if (!session) {
      return { ok: false, error: "Attendance session not found.", status: 404 };
    }

    const { data: enrollments, error: enrErr } = await supabase
      .from("class_enrollments")
      .select("student_id")
      .eq("class_id", session.class_id);

    if (enrErr) throw new Error(enrErr.message);

    const enrolledSet = new Set((enrollments ?? []).map((e) => e.student_id));
    for (const item of parsed.data.records) {
      if (!enrolledSet.has(item.studentId)) {
        return {
          ok: false,
          error: "One or more students are not enrolled in this class.",
          status: 400,
        };
      }
    }

    const { error: upsertErr } = await supabase.from("attendance_records").upsert(
      parsed.data.records.map((r) => ({
        session_id: parsed.data.sessionId,
        student_id: r.studentId,
        status: r.status,
        source: "manual" as const,
        marked_by: teacher.id,
      })),
      { onConflict: "session_id,student_id" },
    );

    if (upsertErr) return { ok: false, error: upsertErr.message, status: 400 };

    revalidatePath(`/teacher/attendance/${parsed.data.sessionId}`);
    revalidatePath("/teacher/attendance");
    revalidatePath("/teacher");
    revalidatePath("/student");
    revalidatePath("/student/attendance");

    return { ok: true, data: { savedCount: parsed.data.records.length } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function closeAttendanceSessionAction(
  sessionId: string,
): Promise<ActionResult<{ closedAt: string }>> {
  try {
    await requireTeacherGuard();
    const parsed = closeSessionSchema.safeParse({ sessionId });
    if (!parsed.success) {
      return { ok: false, error: "Invalid session ID.", status: 400 };
    }

    const supabase = await createSupabaseServerClient();
    const { data: sessionRow, error: sessErr } = await supabase
      .from("attendance_sessions")
      .select("id, class_id, status")
      .eq("id", parsed.data.sessionId)
      .maybeSingle();

    if (sessErr) throw new Error(sessErr.message);
    if (!sessionRow) {
      return { ok: false, error: "Attendance session not found.", status: 404 };
    }
    if (sessionRow.status === "completed") {
      return { ok: false, error: "Attendance session is already closed.", status: 400 };
    }

    const [{ data: enrollments, error: enrErr }, { data: records, error: recErr }] =
      await Promise.all([
        supabase
          .from("class_enrollments")
          .select("student_id")
          .eq("class_id", sessionRow.class_id),
        supabase
          .from("attendance_records")
          .select("student_id")
          .eq("session_id", sessionRow.id),
      ]);

    if (enrErr) throw new Error(enrErr.message);
    if (recErr) throw new Error(recErr.message);

    const enrolledIds = (enrollments ?? []).map((e) => e.student_id);
    const markedSet = new Set((records ?? []).map((r) => r.student_id));
    const unmarkedCount = enrolledIds.filter((id) => !markedSet.has(id)).length;

    if (enrolledIds.length > 0 && unmarkedCount > 0) {
      return {
        ok: false,
        error: `Please mark attendance for all ${unmarkedCount} remaining enrolled student(s) before closing the session.`,
        status: 400,
      };
    }

    const closedAt = new Date().toISOString();
    const { error: updateErr } = await supabase
      .from("attendance_sessions")
      .update({ status: "completed", closed_at: closedAt })
      .eq("id", sessionRow.id);

    if (updateErr) return { ok: false, error: updateErr.message, status: 400 };

    // Trigger Phase 6 low-attendance evaluation & alerts without failing session close if email fails
    if (enrolledIds.length > 0) {
      try {
        await dispatchLowAttendanceAlerts({
          studentIdsFilter: enrolledIds,
          sendEmails: true,
        });
      } catch {
        // Non-fatal: cron endpoint will retry if notification dispatch encounters transient issues
      }
    }

    revalidatePath(`/teacher/attendance/${sessionRow.id}`);
    revalidatePath("/teacher/attendance");
    revalidatePath("/teacher");
    revalidatePath("/teacher/reports");
    revalidatePath("/student");
    revalidatePath("/student/attendance");

    return { ok: true, data: { closedAt } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function listAttendanceHistoryAction(filters?: {
  classId?: string;
  subjectId?: string;
  status?: string;
}): Promise<ActionResult<AttendanceSessionSummary[]>> {
  try {
    await requireTeacherGuard();
    const supabase = await createSupabaseServerClient();

    let query = supabase
      .from("attendance_sessions")
      .select(
        "id, class_id, subject_id, teacher_id, session_date, topic, status, closed_at, classes(code, name), subjects(code, name)",
      )
      .order("session_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (filters?.classId && filters.classId !== "all") {
      query = query.eq("class_id", filters.classId);
    }
    if (filters?.subjectId && filters.subjectId !== "all") {
      query = query.eq("subject_id", filters.subjectId);
    }
    if (filters?.status === "open" || filters?.status === "completed") {
      query = query.eq("status", filters.status);
    }

    const [
      { data: sessions, error: sessErr },
      { data: records, error: recErr },
      { data: enrollments, error: enrErr },
    ] = await Promise.all([
      query,
      supabase.from("attendance_records").select("session_id, status"),
      supabase.from("class_enrollments").select("class_id"),
    ]);

    if (sessErr) throw new Error(sessErr.message);
    if (recErr) throw new Error(recErr.message);
    if (enrErr) throw new Error(enrErr.message);

    const enrolledByClass = new Map<string, number>();
    for (const row of enrollments ?? []) {
      enrolledByClass.set(row.class_id, (enrolledByClass.get(row.class_id) ?? 0) + 1);
    }

    const countsBySession = new Map<string, { present: number; absent: number }>();
    for (const r of records ?? []) {
      const c = countsBySession.get(r.session_id) ?? { present: 0, absent: 0 };
      if (r.status === "present") c.present += 1;
      else c.absent += 1;
      countsBySession.set(r.session_id, c);
    }

    const summaries: AttendanceSessionSummary[] = (sessions ?? []).map((row) => {
      const cls = row.classes as unknown as { code?: string; name?: string } | null;
      const subj = row.subjects as unknown as { code?: string; name?: string } | null;
      const counts = countsBySession.get(row.id) ?? { present: 0, absent: 0 };
      const totalMarked = counts.present + counts.absent;

      return {
        id: row.id,
        classId: row.class_id,
        className: cls?.name ?? "Class",
        classCode: cls?.code ?? "CLS",
        subjectId: row.subject_id,
        subjectName: subj?.name ?? "Subject",
        subjectCode: subj?.code ?? "SUBJ",
        teacherId: row.teacher_id,
        sessionDate: row.session_date,
        topic: row.topic,
        status: row.status,
        closedAt: row.closed_at,
        presentCount: counts.present,
        absentCount: counts.absent,
        enrolledCount: enrolledByClass.get(row.class_id) ?? 0,
        attendancePercentage:
          row.status === "completed"
            ? calculateAttendancePercentage(counts.present, totalMarked)
            : 0,
      };
    });

    return { ok: true, data: summaries };
  } catch (err) {
    return toActionError(err);
  }
}

export async function getTeacherDashboardOverviewAction(): Promise<
  ActionResult<TeacherDashboardOverview>
> {
  try {
    await requireTeacherGuard();
    const supabase = await createSupabaseServerClient();

    const [
      { data: studentsRaw, error: stuErr },
      { data: classesRaw, error: clsErr },
      { data: subjectsRaw, error: subjErr },
      { data: sessionsRaw, error: sessErr },
      { data: recordsRaw, error: recErr },
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, student_id_number, department")
        .eq("role", "student"),
      supabase.from("classes").select("id"),
      supabase.from("subjects").select("id"),
      supabase
        .from("attendance_sessions")
        .select(
          "id, class_id, subject_id, teacher_id, session_date, topic, status, closed_at, classes(code, name), subjects(code, name)",
        )
        .order("session_date", { ascending: false }),
      supabase
        .from("attendance_records")
        .select("id, session_id, student_id, status, source, checked_in_at"),
    ]);

    if (stuErr) throw new Error(stuErr.message);
    if (clsErr) throw new Error(clsErr.message);
    if (subjErr) throw new Error(subjErr.message);
    if (sessErr) throw new Error(sessErr.message);
    if (recErr) throw new Error(recErr.message);

    const sessions: RawSessionForCalculation[] = (sessionsRaw ?? []).map((row) => {
      const cls = row.classes as unknown as { name?: string } | null;
      const subj = row.subjects as unknown as { code?: string; name?: string } | null;
      return {
        id: row.id,
        classId: row.class_id,
        className: cls?.name ?? "Class",
        subjectId: row.subject_id,
        subjectCode: subj?.code ?? "SUBJ",
        subjectName: subj?.name ?? "Subject",
        sessionDate: row.session_date,
        topic: row.topic,
        status: row.status,
      };
    });

    const records: RawRecordForCalculation[] = (recordsRaw ?? []).map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      studentId: r.student_id,
      status: r.status,
      source: r.source,
      checkedInAt: r.checked_in_at,
    }));

    const students = (studentsRaw ?? []).map((s) => ({
      id: s.id,
      fullName: s.full_name,
      studentIdNumber: s.student_id_number,
      department: s.department,
    }));

    const stats = aggregateTeacherAttendanceStats({
      sessions,
      records,
      students,
    });

    // Weekly trend across recent completed sessions grouped by date
    const completedByDate = new Map<
      string,
      { present: number; total: number; sessions: Set<string> }
    >();
    const completedIds = new Set(
      sessions.filter((s) => s.status === "completed").map((s) => s.id),
    );
    const sessionDateMap = new Map(sessions.map((s) => [s.id, s.sessionDate]));

    for (const s of sessions) {
      if (s.status !== "completed") continue;
      const entry = completedByDate.get(s.sessionDate) ?? {
        present: 0,
        total: 0,
        sessions: new Set<string>(),
      };
      entry.sessions.add(s.id);
      completedByDate.set(s.sessionDate, entry);
    }

    for (const r of records) {
      if (!completedIds.has(r.sessionId)) continue;
      const dt = sessionDateMap.get(r.sessionId);
      if (!dt) continue;
      const entry = completedByDate.get(dt);
      if (!entry) continue;
      entry.total += 1;
      if (r.status === "present") entry.present += 1;
    }

    const weeklyTrend: WeeklyAttendancePoint[] = Array.from(completedByDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([date, bucket]) => {
        const presentRate = calculateAttendancePercentage(bucket.present, bucket.total);
        return {
          label: date,
          presentRate,
          absentRate:
            bucket.total > 0 ? Math.round((100 - presentRate) * 100) / 100 : 0,
          sessionsCount: bucket.sessions.size,
        };
      });

    const historyRes = await listAttendanceHistoryAction();
    const recentSessions = historyRes.ok ? historyRes.data.slice(0, 8) : [];
    const atRiskStudents = stats.studentSummaries.filter((s) => s.isBelowThreshold);

    return {
      ok: true,
      data: {
        totalStudents: students.length,
        totalClasses: (classesRaw ?? []).length,
        totalSubjects: (subjectsRaw ?? []).length,
        completedSessionsCount: stats.completedSessionsCount,
        openSessionsCount: (sessionsRaw ?? []).filter((s) => s.status === "open").length,
        overallAttendancePercentage: stats.overallPercentage,
        atRiskStudentsCount: atRiskStudents.length,
        subjectStats: stats.subjectStats,
        weeklyTrend,
        atRiskStudents,
        recentSessions,
      },
    };
  } catch (err) {
    return toActionError(err);
  }
}
