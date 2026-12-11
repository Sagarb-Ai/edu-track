"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherGuard } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  assignStudentsToClassSchema,
  classSchema,
  type AssignStudentsToClassInput,
  type ClassInput,
} from "@/lib/validations/academic";
import { toActionError, type ActionResult } from "./action-result";
import type { ClassSummary } from "@/types/academic";

export async function listClassesAction(): Promise<ActionResult<ClassSummary[]>> {
  try {
    await requireTeacherGuard();
    const supabase = await createSupabaseServerClient();

    const [
      { data: classes, error: clsErr },
      { data: enrollments, error: enrErr },
      { data: subjects, error: subjErr },
    ] = await Promise.all([
      supabase
        .from("classes")
        .select("id, code, name, academic_year, semester, description, created_at")
        .order("code", { ascending: true }),
      supabase.from("class_enrollments").select("class_id"),
      supabase.from("subjects").select("class_id"),
    ]);

    if (clsErr) throw new Error(clsErr.message);
    if (enrErr) throw new Error(enrErr.message);
    if (subjErr) throw new Error(subjErr.message);

    const studentCounts = new Map<string, number>();
    for (const row of enrollments ?? []) {
      studentCounts.set(row.class_id, (studentCounts.get(row.class_id) ?? 0) + 1);
    }

    const subjectCounts = new Map<string, number>();
    for (const row of subjects ?? []) {
      if (row.class_id) {
        subjectCounts.set(row.class_id, (subjectCounts.get(row.class_id) ?? 0) + 1);
      }
    }

    const data: ClassSummary[] = (classes ?? []).map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      academicYear: c.academic_year,
      semester: c.semester,
      description: c.description,
      studentCount: studentCounts.get(c.id) ?? 0,
      subjectCount: subjectCounts.get(c.id) ?? 0,
      createdAt: c.created_at,
    }));

    return { ok: true, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function getClassStudentIdsAction(
  classId: string,
): Promise<ActionResult<string[]>> {
  try {
    await requireTeacherGuard();
    const parsedId = z.string().uuid().safeParse(classId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid class ID.", status: 400 };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("class_enrollments")
      .select("student_id")
      .eq("class_id", parsedId.data);

    if (error) throw new Error(error.message);
    return { ok: true, data: (data ?? []).map((r) => r.student_id) };
  } catch (err) {
    return toActionError(err);
  }
}

export async function createClassAction(
  input: ClassInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = classSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid class details.",
        status: 400,
      };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("classes")
      .insert({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        academic_year: parsed.data.academicYear,
        semester: parsed.data.semester,
        description: parsed.data.description || null,
        created_by: teacher.id,
      })
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message, status: 400 };

    revalidatePath("/teacher/classes");
    revalidatePath("/teacher/subjects");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateClassAction(
  input: ClassInput,
): Promise<ActionResult<void>> {
  try {
    await requireTeacherGuard();
    const parsed = classSchema.safeParse(input);
    if (!parsed.success || !parsed.data.id) {
      return {
        ok: false,
        error: parsed.error?.issues[0]?.message ?? "Class ID and valid fields are required.",
        status: 400,
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("classes")
      .update({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        academic_year: parsed.data.academicYear,
        semester: parsed.data.semester,
        description: parsed.data.description || null,
      })
      .eq("id", parsed.data.id);

    if (error) return { ok: false, error: error.message, status: 400 };

    revalidatePath("/teacher/classes");
    revalidatePath("/teacher/subjects");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteClassAction(
  classId: string,
): Promise<ActionResult<void>> {
  try {
    await requireTeacherGuard();
    const parsedId = z.string().uuid().safeParse(classId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid class ID.", status: 400 };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("classes")
      .delete()
      .eq("id", parsedId.data);

    if (error) return { ok: false, error: error.message, status: 400 };

    revalidatePath("/teacher/classes");
    revalidatePath("/teacher/students");
    revalidatePath("/teacher/subjects");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function assignStudentsToClassAction(
  input: AssignStudentsToClassInput,
): Promise<ActionResult<void>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = assignStudentsToClassSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "Invalid student assignment payload.", status: 400 };
    }

    const supabase = await createSupabaseServerClient();
    const { error: delErr } = await supabase
      .from("class_enrollments")
      .delete()
      .eq("class_id", parsed.data.classId);

    if (delErr) return { ok: false, error: delErr.message, status: 400 };

    if (parsed.data.studentIds.length > 0) {
      const { error: insErr } = await supabase.from("class_enrollments").insert(
        parsed.data.studentIds.map((studentId) => ({
          class_id: parsed.data.classId,
          student_id: studentId,
          assigned_by: teacher.id,
        })),
      );
      if (insErr) return { ok: false, error: insErr.message, status: 400 };
    }

    revalidatePath("/teacher/classes");
    revalidatePath("/teacher/students");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}
