import {
  getTeacherDashboardOverviewAction,
  listAttendanceHistoryAction,
} from "@/lib/actions/teacher-attendance";
import { listClassesAction } from "@/lib/actions/teacher-classes";
import { listSubjectsAction } from "@/lib/actions/teacher-subjects";
import { AttendanceHub } from "@/components/teacher/attendance/attendance-hub";
import { ErrorState } from "@/components/shared/state-views";

export default async function TeacherAttendancePage() {
  const [historyRes, overviewRes, classesRes, subjectsRes] = await Promise.all([
    listAttendanceHistoryAction(),
    getTeacherDashboardOverviewAction(),
    listClassesAction(),
    listSubjectsAction(),
  ]);

  if (!historyRes.ok) {
    return (
      <ErrorState
        title="Unable to load attendance module"
        message={historyRes.error}
      />
    );
  }

  return (
    <AttendanceHub
      initialSessions={historyRes.data}
      subjectStats={overviewRes.ok ? overviewRes.data.subjectStats : []}
      overallPercentage={
        overviewRes.ok ? overviewRes.data.overallAttendancePercentage : 0
      }
      classes={classesRes.ok ? classesRes.data : []}
      subjects={subjectsRes.ok ? subjectsRes.data : []}
    />
  );
}
