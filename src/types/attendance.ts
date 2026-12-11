export type UserRole = "teacher" | "student";

export type AttendanceStatus = "present" | "absent";

export type AttendanceSource = "manual" | "qr";

export type AttendanceSessionStatus = "open" | "completed";

export type UiViewState = "ready" | "loading" | "empty" | "error";

export interface KpiMetric {
  id: string;
  label: string;
  value: string;
  subtitle: string;
  trendLabel?: string;
  trendDirection?: "up" | "down" | "neutral";
  tone?: "default" | "success" | "warning" | "danger";
}

export interface WeeklyAttendancePoint {
  label: string;
  presentRate: number;
  absentRate: number;
  sessionsCount: number;
}

export interface SubjectAttendanceStat {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  classId: string;
  className: string;
  completedSessions: number;
  presentCount: number;
  absentCount: number;
  attendancePercentage: number;
  isBelowThreshold: boolean;
}

export interface StudentAttendanceSummary {
  studentId: string;
  studentName: string;
  studentIdNumber: string | null;
  department: string | null;
  completedSessions: number;
  presentCount: number;
  absentCount: number;
  attendancePercentage: number;
  isBelowThreshold: boolean;
}

export interface AttendanceSessionSummary {
  id: string;
  classId: string;
  className: string;
  classCode: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  teacherId: string;
  sessionDate: string;
  topic: string | null;
  status: AttendanceSessionStatus;
  closedAt: string | null;
  presentCount: number;
  absentCount: number;
  enrolledCount: number;
  attendancePercentage: number;
}

export interface StudentAttendanceHistoryItem {
  recordId: string;
  sessionId: string;
  sessionDate: string;
  className: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  topic: string | null;
  sessionStatus: AttendanceSessionStatus;
  status: AttendanceStatus;
  source: AttendanceSource;
  checkedInAt: string | null;
}

export interface StudentDashboardOverview {
  overallPercentage: number;
  presentCount: number;
  absentCount: number;
  totalCompletedSessions: number;
  isBelowThreshold: boolean;
  subjectBreakdown: SubjectAttendanceStat[];
  recentHistory: StudentAttendanceHistoryItem[];
}

export interface TeacherDashboardOverview {
  totalStudents: number;
  totalClasses: number;
  totalSubjects: number;
  completedSessionsCount: number;
  openSessionsCount: number;
  overallAttendancePercentage: number;
  atRiskStudentsCount: number;
  subjectStats: SubjectAttendanceStat[];
  weeklyTrend: WeeklyAttendancePoint[];
  atRiskStudents: StudentAttendanceSummary[];
  recentSessions: AttendanceSessionSummary[];
}
