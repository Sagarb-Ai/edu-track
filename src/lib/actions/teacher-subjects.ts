"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherGuard } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  assignTeachersToSubjectSchema,
  subjectSchema,
  type AssignTeachersToSubjectInput,
  type SubjectInput,
} from "@/lib/validations/academic";
import { toActionError, type ActionResult } from "./action-result";
import type { SubjectSummary, TeacherDirectoryEntry } from "@/types/academic";

export async function listSubjectsAction(): Promise<ActionResult<SubjectSummary[]>> {
  try {
    await requireTeacherGuard();
    const supabase = await createSupabaseServerClient();

    const [{ data: subjects, error: subjErr }, { data: assignments, error: assErr }] =
      await Promise.all([
        supabase
          .from("subjects")
          .select(
            "id, code, name, class_id, credits, description, created_at, classes(id, code, name)",
          )
          .order("code", { ascending: true }),
        supabase
          .from("subject_teachers")
          .select(
            "subject_id, teacher_id, profiles!subject_teachers_teacher_id_fkey(id, full_name, department)",
          ),
      ]);

    if (subjErr) throw new Error(subjErr.message);
    if (assErr) throw new Error(assErr.message);

    const teachersBySubject = new Map<
      string,
      Array<{ id: string; fullName: string; department: string | null }>
    >();

    for (const row of assignments ?? []) {
      const teacher = row.profiles as unknown as {
        id: string;
        full_name: string;
        department: string | null;
      } | null;
      if (!teacher) continue;
      const list = teachersBySubject.get(row.subject_id) ?? [];
      list.push({
        id: teacher.id,
        fullName: teacher.full_name,
        department: teacher.department,
      });
      teachersBySubject.set(row.subject_id, list);
    }

    const data: SubjectSummary[] = (subjects ?? []).map((s) => {
      const cls = s.classes as unknown as {
        id: string;
        code: string;
        name: string;
      } | null;
      return {
        id: s.id,
        code: s.code,
        name: s.name,
        classId: s.class_id,
        className: cls?.name ?? null,
        classCode: cls?.code ?? null,
        credits: s.credits,
        description: s.description,
        teachers: teachersBySubject.get(s.id) ?? [],
        createdAt: s.created_at,
      };
    });

    return { ok: true, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function listTeachersDirectoryAction(): Promise<
  ActionResult<TeacherDirectoryEntry[]>
> {
  try {
    await requireTeacherGuard();
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, department")
      .eq("role", "teacher")
      .order("full_name", { ascending: true });

    if (error) throw new Error(error.message);

    return {
      ok: true,
      data: (data ?? []).map((t) => ({
        id: t.id,
        fullName: t.full_name,
        email: t.email,
        department: t.department,
      })),
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function createSubjectAction(
  input: SubjectInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = subjectSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid subject input.",
        status: 400,
      };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("subjects")
      .insert({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        class_id: parsed.data.classId ?? null,
        credits: parsed.data.credits,
        description: parsed.data.description || null,
        created_by: teacher.id,
      })
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message, status: 400 };

    revalidatePath("/teacher/subjects");
    revalidatePath("/teacher/classes");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateSubjectAction(
  input: SubjectInput,
): Promise<ActionResult<void>> {
  try {
    await requireTeacherGuard();
    const parsed = subjectSchema.safeParse(input);
    if (!parsed.success || !parsed.data.id) {
      return {
        ok: false,
        error: parsed.error?.issues[0]?.message ?? "Subject ID and valid fields are required.",
        status: 400,
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("subjects")
      .update({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        class_id: parsed.data.classId ?? null,
        credits: parsed.data.credits,
        description: parsed.data.description || null,
      })
      .eq("id", parsed.data.id);

    if (error) return { ok: false, error: error.message, status: 400 };

    revalidatePath("/teacher/subjects");
    revalidatePath("/teacher/classes");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteSubjectAction(
  subjectId: string,
): Promise<ActionResult<void>> {
  try {
    await requireTeacherGuard();
    const parsedId = z.string().uuid().safeParse(subjectId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid subject ID.", status: 400 };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("subjects")
      .delete()
      .eq("id", parsedId.data);

    if (error) return { ok: false, error: error.message, status: 400 };

    revalidatePath("/teacher/subjects");
    revalidatePath("/teacher/classes");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function assignTeachersToSubjectAction(
  input: AssignTeachersToSubjectInput,
): Promise<ActionResult<void>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = assignTeachersToSubjectSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "Invalid teacher assignment payload.", status: 400 };
    }

    const supabase = await createSupabaseServerClient();
    const { error: delErr } = await supabase
      .from("subject_teachers")
      .delete()
      .eq("subject_id", parsed.data.subjectId);

    if (delErr) return { ok: false, error: delErr.message, status: 400 };

    if (parsed.data.teacherIds.length > 0) {
      const { error: insErr } = await supabase.from("subject_teachers").insert(
        parsed.data.teacherIds.map((teacherId) => ({
          subject_id: parsed.data.subjectId,
          teacher_id: teacherId,
          assigned_by: teacher.id,
        })),
      );
      if (insErr) return { ok: false, error: insErr.message, status: 400 };
    }

    revalidatePath("/teacher/subjects");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}
