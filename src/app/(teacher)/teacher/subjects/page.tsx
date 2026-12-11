import {
  listSubjectsAction,
  listTeachersDirectoryAction,
} from "@/lib/actions/teacher-subjects";
import { listClassesAction } from "@/lib/actions/teacher-classes";
import { SubjectsManager } from "@/components/teacher/subjects/subjects-manager";
import { ErrorState } from "@/components/shared/state-views";

export default async function TeacherSubjectsPage() {
  const [subjectsRes, classesRes, teachersRes] = await Promise.all([
    listSubjectsAction(),
    listClassesAction(),
    listTeachersDirectoryAction(),
  ]);

  if (!subjectsRes.ok) {
    return (
      <ErrorState
        title="Unable to load subjects"
        message={subjectsRes.error}
      />
    );
  }

  return (
    <SubjectsManager
      initialSubjects={subjectsRes.data}
      classes={classesRes.ok ? classesRes.data : []}
      teachers={teachersRes.ok ? teachersRes.data : []}
    />
  );
}
