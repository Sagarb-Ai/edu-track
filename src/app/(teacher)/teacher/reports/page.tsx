import { getTeacherAttendanceReport } from "@/lib/reports/attendance-reports";
import { listClassesAction } from "@/lib/actions/teacher-classes";
import { listSubjectsAction } from "@/lib/actions/teacher-subjects";
import { TeacherReportsView } from "@/components/teacher/reports/reports-view";

export default async function TeacherReportsPage() {
  const [report, classesRes, subjectsRes] = await Promise.all([
    getTeacherAttendanceReport(),
    listClassesAction(),
    listSubjectsAction(),
  ]);

  return (
    <TeacherReportsView
      initialReport={report}
      classes={classesRes.ok ? classesRes.data : []}
      subjects={subjectsRes.ok ? subjectsRes.data : []}
    />
  );
}
