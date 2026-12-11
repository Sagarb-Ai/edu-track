"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherGuard } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createStudentSchema,
  updateStudentSchema,
  type CreateStudentInput,
  type UpdateStudentInput,
} from "@/lib/validations/academic";
import { toActionError, type ActionResult } from "./action-result";
import type { StudentWithClasses } from "@/types/academic";

export async function listStudentsAction(filters?: {
  search?: string;
  department?: string;
  classId?: string;
}): Promise<ActionResult<StudentWithClasses[]>> {
  try {
    await requireTeacherGuard();
    const supabase = await createSupabaseServerClient();

    let query = supabase
      .from("profiles")
      .select("id, email, full_name, student_id_number, department, created_at")
      .eq("role", "student")
      .order("full_name", { ascending: true });

    if (filters?.department && filters.department !== "all") {
      query = query.eq("department", filters.department);
    }

    const [{ data: profiles, error: profErr }, { data: enrollments, error: enrErr }] =
      await Promise.all([
        query,
        supabase
          .from("class_enrollments")
          .select("student_id, class_id, classes(id, code, name)"),
      ]);

    if (profErr) throw new Error(profErr.message);
    if (enrErr) throw new Error(enrErr.message);

    const classesByStudent = new Map<
      string,
      Array<{ id: string; code: string; name: string }>
    >();

    for (const row of enrollments ?? []) {
      const cls = row.classes as unknown as {
        id: string;
        code: string;
        name: string;
      } | null;
      if (!cls) continue;
      const arr = classesByStudent.get(row.student_id) ?? [];
      arr.push({ id: cls.id, code: cls.code, name: cls.name });
      classesByStudent.set(row.student_id, arr);
    }

    let result: StudentWithClasses[] = (profiles ?? []).map((p) => ({
      id: p.id,
      email: p.email,
      fullName: p.full_name,
      studentIdNumber: p.student_id_number,
      department: p.department,
      createdAt: p.created_at,
      classes: classesByStudent.get(p.id) ?? [],
    }));

    if (filters?.classId && filters.classId !== "all") {
      result = result.filter((s) =>
        s.classes.some((c) => c.id === filters.classId),
      );
    }

    if (filters?.search && filters.search.trim()) {
      const term = filters.search.trim().toLowerCase();
      result = result.filter(
        (s) =>
          s.fullName.toLowerCase().includes(term) ||
          s.email.toLowerCase().includes(term) ||
          (s.studentIdNumber ?? "").toLowerCase().includes(term),
      );
    }

    return { ok: true, data: result };
  } catch (err) {
    return toActionError(err);
  }
}

export async function getStudentDetailAction(
  studentId: string,
): Promise<ActionResult<StudentWithClasses>> {
  try {
    await requireTeacherGuard();
    const idCheck = z.string().uuid().safeParse(studentId);
    if (!idCheck.success) {
      return { ok: false, error: "Invalid student identifier." };
    }

    const supabase = await createSupabaseServerClient();
    const [{ data: profile, error: profErr }, { data: enrollments, error: enrErr }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("id, email, full_name, student_id_number, department, created_at")
          .eq("id", idCheck.data)
          .eq("role", "student")
          .maybeSingle(),
        supabase
          .from("class_enrollments")
          .select("classes(id, code, name)")
          .eq("student_id", idCheck.data),
      ]);

    if (profErr) throw new Error(profErr.message);
    if (enrErr) throw new Error(enrErr.message);
    if (!profile) {
      return { ok: false, error: "Student profile not found.", status: 404 };
    }

    const classes = (enrollments ?? [])
      .map((row) => row.classes as unknown as { id: string; code: string; name: string } | null)
      .filter((c): c is { id: string; code: string; name: string } => c !== null);

    return {
      ok: true,
      data: {
        id: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        studentIdNumber: profile.student_id_number,
        department: profile.department,
        createdAt: profile.created_at,
        classes,
      },
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function createStudentAction(
  input: CreateStudentInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = createStudentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid student input.",
        status: 400,
      };
    }

    const data = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: data.fullName,
        role: "student",
      },
    });

    if (authErr || !createdAuth.user) {
      return {
        ok: false,
        error: authErr?.message ?? "Failed to provision student auth account.",
        status: 400,
      };
    }

    const userId = createdAuth.user.id;

    const { error: profileErr } = await admin.from("profiles").insert({
      id: userId,
      email: data.email,
      full_name: data.fullName,
      role: "student",
      student_id_number: data.studentIdNumber,
      department: data.department,
      created_by: teacher.id,
    });

    if (profileErr) {
      // Roll back auth user on profile insert failure
      await admin.auth.admin.deleteUser(userId);
      return { ok: false, error: profileErr.message, status: 400 };
    }

    if (data.classIds.length > 0) {
      const { error: enrollErr } = await admin.from("class_enrollments").insert(
        data.classIds.map((classId) => ({
          class_id: classId,
          student_id: userId,
          assigned_by: teacher.id,
        })),
      );
      if (enrollErr) {
        return { ok: false, error: enrollErr.message, status: 400 };
      }
    }

    revalidatePath("/teacher/students");
    revalidatePath("/teacher/classes");
    return { ok: true, data: { id: userId } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateStudentAction(
  input: UpdateStudentInput,
): Promise<ActionResult<void>> {
  try {
    await requireTeacherGuard();
    const parsed = updateStudentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid student update input.",
        status: 400,
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: parsed.data.fullName,
        student_id_number: parsed.data.studentIdNumber,
        department: parsed.data.department,
      })
      .eq("id", parsed.data.id)
      .eq("role", "student");

    if (error) {
      return { ok: false, error: error.message, status: 400 };
    }

    revalidatePath("/teacher/students");
    revalidatePath(`/teacher/students/${parsed.data.id}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteStudentAction(
  studentId: string,
): Promise<ActionResult<void>> {
  try {
    await requireTeacherGuard();
    const parsedId = z.string().uuid().safeParse(studentId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid student ID.", status: 400 };
    }

    const admin = createSupabaseAdminClient();
    const { data: target, error: fetchErr } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (!target || target.role !== "student") {
      return {
        ok: false,
        error: "Target student profile not found.",
        status: 404,
      };
    }

    const { error: deleteErr } = await admin.auth.admin.deleteUser(parsedId.data);
    if (deleteErr) {
      return { ok: false, error: deleteErr.message, status: 400 };
    }

    revalidatePath("/teacher/students");
    revalidatePath("/teacher/classes");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function assignClassesToStudentAction(input: {
  studentId: string;
  classIds: string[];
}): Promise<ActionResult<void>> {
  try {
    const teacher = await requireTeacherGuard();
    const schema = z.object({
      studentId: z.string().uuid(),
      classIds: z.array(z.string().uuid()),
    });
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "Invalid class assignment payload.", status: 400 };
    }

    const supabase = await createSupabaseServerClient();
    const { error: delErr } = await supabase
      .from("class_enrollments")
      .delete()
      .eq("student_id", parsed.data.studentId);

    if (delErr) return { ok: false, error: delErr.message, status: 400 };

    if (parsed.data.classIds.length > 0) {
      const { error: insErr } = await supabase.from("class_enrollments").insert(
        parsed.data.classIds.map((classId) => ({
          class_id: classId,
          student_id: parsed.data.studentId,
          assigned_by: teacher.id,
        })),
      );
      if (insErr) return { ok: false, error: insErr.message, status: 400 };
    }

    revalidatePath("/teacher/students");
    revalidatePath(`/teacher/students/${parsed.data.studentId}`);
    revalidatePath("/teacher/classes");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}
