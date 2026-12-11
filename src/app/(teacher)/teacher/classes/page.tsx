import { listClassesAction } from "@/lib/actions/teacher-classes";
import { listStudentsAction } from "@/lib/actions/teacher-students";
import { ClassesManager } from "@/components/teacher/classes/classes-manager";
import { ErrorState } from "@/components/shared/state-views";

export default async function TeacherClassesPage() {
  const [classesRes, studentsRes] = await Promise.all([
    listClassesAction(),
    listStudentsAction(),
  ]);

  if (!classesRes.ok) {
    return (
      <ErrorState
        title="Unable to load classes"
        message={classesRes.error}
      />
    );
  }

  return (
    <ClassesManager
      initialClasses={classesRes.data}
      students={studentsRes.ok ? studentsRes.data : []}
    />
  );
}
