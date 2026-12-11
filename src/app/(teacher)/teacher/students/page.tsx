import { listStudentsAction } from "@/lib/actions/teacher-students";
import { listClassesAction } from "@/lib/actions/teacher-classes";
import { StudentsManager } from "@/components/teacher/students/students-manager";
import { ErrorState } from "@/components/shared/state-views";

export default async function TeacherStudentsPage() {
  const [studentsRes, classesRes] = await Promise.all([
    listStudentsAction(),
    listClassesAction(),
  ]);

  if (!studentsRes.ok) {
    return (
      <ErrorState
        title="Unable to load students"
        message={studentsRes.error}
      />
    );
  }

  return (
    <StudentsManager
      initialStudents={studentsRes.data}
      classes={classesRes.ok ? classesRes.data : []}
    />
  );
}
