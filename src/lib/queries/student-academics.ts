import "server-only";
import { requireStudentGuard } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { StudentAcademicOverview } from "@/types/academic";

export async function getStudentAcademicOverview(): Promise<StudentAcademicOverview> {
  const profile = await requireStudentGuard();
  const supabase = await createSupabaseServerClient();

  const [
    { data: enrollments, error: enrErr },
    { data: subjectsRaw, error: subjErr },
    { data: teachersRaw, error: teachErr },
  ] = await Promise.all([
    supabase
      .from("class_enrollments")
      .select("classes(id, code, name, academic_year, semester, description)")
      .eq("student_id", profile.id),
    supabase
      .from("subjects")
      .select("id, code, name, class_id, credits, description, classes(name)")
      .order("code"),
    supabase.rpc("get_teachers_for_student"),
  ]);

  if (enrErr) throw new Error(enrErr.message);
  if (subjErr) throw new Error(subjErr.message);
  if (teachErr) throw new Error(teachErr.message);

  const classes = (enrollments ?? [])
    .map(
      (row) =>
        row.classes as unknown as {
          id: string;
          code: string;
          name: string;
          academic_year: string;
          semester: string;
          description: string | null;
        } | null,
    )
    .filter((c): c is NonNullable<typeof c> => c !== null)
    .map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      academicYear: c.academic_year,
      semester: c.semester,
      description: c.description,
    }));

  const teachersBySubject = new Map<
    string,
    Array<{ id: string; fullName: string; department: string | null }>
  >();
  for (const row of teachersRaw ?? []) {
    const arr = teachersBySubject.get(row.subject_id) ?? [];
    arr.push({
      id: row.teacher_id,
      fullName: row.full_name,
      department: row.department,
    });
    teachersBySubject.set(row.subject_id, arr);
  }

  const subjects = (subjectsRaw ?? []).map((s) => {
    const cls = s.classes as unknown as { name?: string } | null;
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      classId: s.class_id,
      className: cls?.name ?? null,
      credits: s.credits,
      description: s.description,
      teachers: teachersBySubject.get(s.id) ?? [],
    };
  });

  return {
    profile,
    classes,
    subjects,
  };
}
