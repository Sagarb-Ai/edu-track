import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireTeacherGuard, requireStudentGuard } from "@/lib/auth/guards";
import {
  aggregateStudentAttendance,
  aggregateTeacherAttendanceStats,
  type RawRecordForCalculation,
  type RawSessionForCalculation,
} from "@/lib/attendance/calculations";
import type {
  StudentAttendanceSummary,
  StudentDashboardOverview,
  SubjectAttendanceStat,
} from "@/types/attendance";

export interface ReportFilterParams {
  dateFrom?: string;
  dateTo?: string;
  classId?: string;
  subjectId?: string;
}

export interface TeacherAttendanceReport {
  overallSummary: {
    completedSessionsCount: number;
    totalPresent: number;
    totalAbsent: number;
    overallPercentage: number;
    atRiskStudentsCount: number;
  };
  subjectReport: SubjectAttendanceStat[];
  studentReport: StudentAttendanceSummary[];
}

export async function getTeacherAttendanceReport(
  filters: ReportFilterParams = {},
): Promise<TeacherAttendanceReport> {
  await requireTeacherGuard();
  const supabase = await createSupabaseServerClient();

  let sessionsQuery = supabase
    .from("attendance_sessions")
    .select(
      "id, class_id, subject_id, session_date, topic, status, classes(name), subjects(code, name)",
    )
    .eq("status", "completed")
    .order("session_date", { ascending: false });

  if (filters.dateFrom) {
    sessionsQuery = sessionsQuery.gte("session_date", filters.dateFrom);
  }
  if (filters.dateTo) {
    sessionsQuery = sessionsQuery.lte("session_date", filters.dateTo);
  }
  if (filters.classId && filters.classId !== "all") {
    sessionsQuery = sessionsQuery.eq("class_id", filters.classId);
  }
  if (filters.subjectId && filters.subjectId !== "all") {
    sessionsQuery = sessionsQuery.eq("subject_id", filters.subjectId);
  }

  const [{ data: sessionsRaw, error: sessErr }, { data: studentsRaw, error: stuErr }] =
    await Promise.all([
      sessionsQuery,
      supabase
        .from("profiles")
        .select("id, full_name, student_id_number, department")
        .eq("role", "student")
        .order("full_name"),
    ]);

  if (sessErr) throw new Error(sessErr.message);
  if (stuErr) throw new Error(stuErr.message);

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

  const sessionIds = sessions.map((s) => s.id);
  let records: RawRecordForCalculation[] = [];

  if (sessionIds.length > 0) {
    const { data: recRaw, error: recErr } = await supabase
      .from("attendance_records")
      .select("id, session_id, student_id, status, source, checked_in_at")
      .in("session_id", sessionIds);

    if (recErr) throw new Error(recErr.message);
    records = (recRaw ?? []).map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      studentId: r.student_id,
      status: r.status,
      source: r.source,
      checkedInAt: r.checked_in_at,
    }));
  }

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

  return {
    overallSummary: {
      completedSessionsCount: stats.completedSessionsCount,
      totalPresent: stats.totalPresent,
      totalAbsent: stats.totalAbsent,
      overallPercentage: stats.overallPercentage,
      atRiskStudentsCount: stats.studentSummaries.filter(
        (s) => s.isBelowThreshold,
      ).length,
    },
    subjectReport: stats.subjectStats,
    studentReport: stats.studentSummaries,
  };
}

export async function getStudentOwnAttendanceReport(
  filters: Pick<ReportFilterParams, "dateFrom" | "dateTo"> = {},
): Promise<StudentDashboardOverview> {
  const student = await requireStudentGuard();
  const supabase = await createSupabaseServerClient();

  let sessionsQuery = supabase
    .from("attendance_sessions")
    .select(
      "id, class_id, subject_id, session_date, topic, status, classes(name), subjects(code, name)",
    )
    .order("session_date", { ascending: false });

  if (filters.dateFrom) {
    sessionsQuery = sessionsQuery.gte("session_date", filters.dateFrom);
  }
  if (filters.dateTo) {
    sessionsQuery = sessionsQuery.lte("session_date", filters.dateTo);
  }

  const [{ data: sessionsRaw, error: sessErr }, { data: recordsRaw, error: recErr }] =
    await Promise.all([
      sessionsQuery,
      supabase
        .from("attendance_records")
        .select("id, session_id, student_id, status, source, checked_in_at")
        .eq("student_id", student.id),
    ]);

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

  return aggregateStudentAttendance({
    studentId: student.id,
    sessions,
    records,
  });
}
