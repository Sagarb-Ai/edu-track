import "server-only";
import { getStudentOwnAttendanceReport } from "@/lib/reports/attendance-reports";
import type { StudentDashboardOverview } from "@/types/attendance";

export function getStudentAttendanceDashboard(filters?: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<StudentDashboardOverview> {
  return getStudentOwnAttendanceReport(filters);
}
