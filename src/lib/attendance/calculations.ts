import type {
  AttendanceSessionStatus,
  AttendanceSource,
  AttendanceStatus,
  StudentAttendanceHistoryItem,
  StudentAttendanceSummary,
  StudentDashboardOverview,
  SubjectAttendanceStat,
} from "@/types/attendance";

export const ATTENDANCE_WARNING_THRESHOLD = 75;

export interface RawSessionForCalculation {
  id: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  sessionDate: string;
  topic: string | null;
  status: AttendanceSessionStatus;
}

export interface RawRecordForCalculation {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  source?: AttendanceSource;
  checkedInAt?: string | null;
}

/**
 * Computes rounded attendance percentage: present / totalCompleted * 100.
 * Returns 0 when no completed sessions exist.
 */
export function calculateAttendancePercentage(
  presentCount: number,
  totalCompletedSessions: number,
): number {
  if (totalCompletedSessions <= 0 || presentCount <= 0) {
    return 0;
  }
  const boundedPresent = Math.min(presentCount, totalCompletedSessions);
  return Math.round((boundedPresent / totalCompletedSessions) * 10000) / 100;
}

/**
 * Returns true strictly when completed sessions exist and percentage < 75%.
 */
export function isBelowAttendanceThreshold(
  percentage: number,
  totalCompletedSessions: number,
  threshold: number = ATTENDANCE_WARNING_THRESHOLD,
): boolean {
  if (totalCompletedSessions <= 0) {
    return false;
  }
  return percentage < threshold;
}

/**
 * Deduplicates attendance records by (sessionId, studentId), keeping the first entry
 * so duplicate rows can never inflate attendance statistics.
 */
export function deduplicateAttendanceRecords(
  records: RawRecordForCalculation[],
): RawRecordForCalculation[] {
  const seen = new Set<string>();
  const unique: RawRecordForCalculation[] = [];

  for (const record of records) {
    const key = `${record.sessionId}:${record.studentId}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(record);
    }
  }

  return unique;
}

/**
 * Aggregates a single student's attendance overview using ONLY completed sessions.
 */
export function aggregateStudentAttendance(params: {
  studentId: string;
  sessions: RawSessionForCalculation[];
  records: RawRecordForCalculation[];
}): StudentDashboardOverview {
  const { studentId, sessions, records } = params;
  const sessionById = new Map<string, RawSessionForCalculation>();
  const completedSessionById = new Map<string, RawSessionForCalculation>();

  for (const session of sessions) {
    sessionById.set(session.id, session);
    if (session.status === "completed") {
      completedSessionById.set(session.id, session);
    }
  }

  const dedupedRecords = deduplicateAttendanceRecords(
    records.filter((r) => r.studentId === studentId),
  );

  let presentCount = 0;
  let absentCount = 0;

  const subjectMap = new Map<
    string,
    {
      subjectId: string;
      subjectCode: string;
      subjectName: string;
      classId: string;
      className: string;
      presentCount: number;
      absentCount: number;
    }
  >();

  const recentHistory: StudentAttendanceHistoryItem[] = [];

  for (const record of dedupedRecords) {
    const anySession = sessionById.get(record.sessionId);
    if (anySession) {
      recentHistory.push({
        recordId: record.id,
        sessionId: anySession.id,
        sessionDate: anySession.sessionDate,
        className: anySession.className,
        subjectId: anySession.subjectId,
        subjectCode: anySession.subjectCode,
        subjectName: anySession.subjectName,
        topic: anySession.topic,
        sessionStatus: anySession.status,
        status: record.status,
        source: record.source ?? "manual",
        checkedInAt: record.checkedInAt ?? null,
      });
    }

    const completedSession = completedSessionById.get(record.sessionId);
    if (!completedSession) {
      continue;
    }

    let bucket = subjectMap.get(completedSession.subjectId);
    if (!bucket) {
      bucket = {
        subjectId: completedSession.subjectId,
        subjectCode: completedSession.subjectCode,
        subjectName: completedSession.subjectName,
        classId: completedSession.classId,
        className: completedSession.className,
        presentCount: 0,
        absentCount: 0,
      };
      subjectMap.set(completedSession.subjectId, bucket);
    }

    if (record.status === "present") {
      presentCount += 1;
      bucket.presentCount += 1;
    } else {
      absentCount += 1;
      bucket.absentCount += 1;
    }
  }

  const totalCompletedSessions = presentCount + absentCount;
  const overallPercentage = calculateAttendancePercentage(
    presentCount,
    totalCompletedSessions,
  );

  const subjectBreakdown: SubjectAttendanceStat[] = Array.from(
    subjectMap.values(),
  )
    .map((item) => {
      const completed = item.presentCount + item.absentCount;
      const pct = calculateAttendancePercentage(item.presentCount, completed);
      return {
        subjectId: item.subjectId,
        subjectCode: item.subjectCode,
        subjectName: item.subjectName,
        classId: item.classId,
        className: item.className,
        completedSessions: completed,
        presentCount: item.presentCount,
        absentCount: item.absentCount,
        attendancePercentage: pct,
        isBelowThreshold: isBelowAttendanceThreshold(pct, completed),
      };
    })
    .sort((a, b) => a.subjectCode.localeCompare(b.subjectCode));

  recentHistory.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));

  return {
    overallPercentage,
    presentCount,
    absentCount,
    totalCompletedSessions,
    isBelowThreshold: isBelowAttendanceThreshold(
      overallPercentage,
      totalCompletedSessions,
    ),
    subjectBreakdown,
    recentHistory,
  };
}

/**
 * Aggregates subject-wise and per-student statistics across completed sessions only.
 */
export function aggregateTeacherAttendanceStats(params: {
  sessions: RawSessionForCalculation[];
  records: RawRecordForCalculation[];
  students: Array<{
    id: string;
    fullName: string;
    studentIdNumber: string | null;
    department: string | null;
  }>;
}): {
  overallPercentage: number;
  totalPresent: number;
  totalAbsent: number;
  completedSessionsCount: number;
  subjectStats: SubjectAttendanceStat[];
  studentSummaries: StudentAttendanceSummary[];
} {
  const { sessions, records, students } = params;
  const completedSessions = sessions.filter((s) => s.status === "completed");
  const completedSessionById = new Map(completedSessions.map((s) => [s.id, s]));
  const dedupedRecords = deduplicateAttendanceRecords(records);

  const subjectMap = new Map<
    string,
    {
      subjectId: string;
      subjectCode: string;
      subjectName: string;
      classId: string;
      className: string;
      sessionIds: Set<string>;
      presentCount: number;
      absentCount: number;
    }
  >();

  for (const session of completedSessions) {
    let entry = subjectMap.get(session.subjectId);
    if (!entry) {
      entry = {
        subjectId: session.subjectId,
        subjectCode: session.subjectCode,
        subjectName: session.subjectName,
        classId: session.classId,
        className: session.className,
        sessionIds: new Set<string>(),
        presentCount: 0,
        absentCount: 0,
      };
      subjectMap.set(session.subjectId, entry);
    }
    entry.sessionIds.add(session.id);
  }

  const studentCounters = new Map<
    string,
    { presentCount: number; absentCount: number }
  >();
  for (const st of students) {
    studentCounters.set(st.id, { presentCount: 0, absentCount: 0 });
  }

  let totalPresent = 0;
  let totalAbsent = 0;

  for (const record of dedupedRecords) {
    const session = completedSessionById.get(record.sessionId);
    if (!session) continue;

    const subjEntry = subjectMap.get(session.subjectId);
    const stuCounter = studentCounters.get(record.studentId);

    if (record.status === "present") {
      totalPresent += 1;
      if (subjEntry) subjEntry.presentCount += 1;
      if (stuCounter) stuCounter.presentCount += 1;
    } else {
      totalAbsent += 1;
      if (subjEntry) subjEntry.absentCount += 1;
      if (stuCounter) stuCounter.absentCount += 1;
    }
  }

  const totalMarks = totalPresent + totalAbsent;
  const overallPercentage = calculateAttendancePercentage(totalPresent, totalMarks);

  const subjectStats: SubjectAttendanceStat[] = Array.from(subjectMap.values())
    .map((entry) => {
      const totalSubjectMarks = entry.presentCount + entry.absentCount;
      const pct = calculateAttendancePercentage(
        entry.presentCount,
        totalSubjectMarks,
      );
      return {
        subjectId: entry.subjectId,
        subjectCode: entry.subjectCode,
        subjectName: entry.subjectName,
        classId: entry.classId,
        className: entry.className,
        completedSessions: entry.sessionIds.size,
        presentCount: entry.presentCount,
        absentCount: entry.absentCount,
        attendancePercentage: pct,
        isBelowThreshold: isBelowAttendanceThreshold(pct, totalSubjectMarks),
      };
    })
    .sort((a, b) => a.subjectCode.localeCompare(b.subjectCode));

  const studentSummaries: StudentAttendanceSummary[] = students
    .map((stu) => {
      const counts = studentCounters.get(stu.id) ?? {
        presentCount: 0,
        absentCount: 0,
      };
      const total = counts.presentCount + counts.absentCount;
      const pct = calculateAttendancePercentage(counts.presentCount, total);
      return {
        studentId: stu.id,
        studentName: stu.fullName,
        studentIdNumber: stu.studentIdNumber,
        department: stu.department,
        completedSessions: total,
        presentCount: counts.presentCount,
        absentCount: counts.absentCount,
        attendancePercentage: pct,
        isBelowThreshold: isBelowAttendanceThreshold(pct, total),
      };
    })
    .sort((a, b) => a.attendancePercentage - b.attendancePercentage);

  return {
    overallPercentage,
    totalPresent,
    totalAbsent,
    completedSessionsCount: completedSessions.length,
    subjectStats,
    studentSummaries,
  };
}
