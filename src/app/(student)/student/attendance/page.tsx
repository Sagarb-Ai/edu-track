import { requireAuth } from "@/lib/auth/session";
import { getStudentAttendanceDashboard } from "@/lib/queries/student-attendance";
import { StudentAttendanceView } from "@/components/student/student-attendance-view";

export default async function StudentAttendancePage() {
  const [profile, overview] = await Promise.all([
    requireAuth("student"),
    getStudentAttendanceDashboard(),
  ]);

  return (
    <StudentAttendanceView
      initialOverview={overview}
      studentName={profile.fullName}
    />
  );
}
