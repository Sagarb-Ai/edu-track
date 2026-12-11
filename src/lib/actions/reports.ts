"use server";

import {
  getStudentOwnAttendanceReport,
  getTeacherAttendanceReport,
  type ReportFilterParams,
  type TeacherAttendanceReport,
} from "@/lib/reports/attendance-reports";
import { toActionError, type ActionResult } from "./action-result";
import type { StudentDashboardOverview } from "@/types/attendance";

export async function fetchTeacherReportAction(
  filters: ReportFilterParams,
): Promise<ActionResult<TeacherAttendanceReport>> {
  try {
    const report = await getTeacherAttendanceReport(filters);
    return { ok: true, data: report };
  } catch (err) {
    return toActionError(err);
  }
}

export async function fetchStudentReportAction(
  filters: Pick<ReportFilterParams, "dateFrom" | "dateTo">,
): Promise<ActionResult<StudentDashboardOverview>> {
  try {
    const report = await getStudentOwnAttendanceReport(filters);
    return { ok: true, data: report };
  } catch (err) {
    return toActionError(err);
  }
}
