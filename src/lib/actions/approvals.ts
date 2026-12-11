"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getAppBaseUrl } from "@/lib/app-url";
import { requireTeacherGuard } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmailWithResend } from "@/lib/email/resend";
import { buildTeacherInviteEmail } from "@/lib/email/templates";
import { generateInviteToken, hashInviteToken } from "@/lib/security/invite-token";
import {
  approveStudentRegistrationSchema,
  approveTeacherRegistrationSchema,
  rejectRegistrationSchema,
  teacherInviteSchema,
  type ApproveStudentRegistrationInput,
  type ApproveTeacherRegistrationInput,
  type RejectRegistrationInput,
  type TeacherInviteInput,
} from "@/lib/validations/registration";
import { toActionError, type ActionResult } from "./action-result";
import type {
  RegistrationRequestSummary,
  TeacherInviteSummary,
} from "@/types/academic";

const INVITE_TTL_HOURS = 72;

interface RequestRow {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  requested_role: "teacher" | "student";
  employee_id: string | null;
  student_id_number: string | null;
  department: string | null;
  phone: string | null;
  class_section: string | null;
  semester: string | null;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  created_at: string;
}

interface InviteRow {
  id: string;
  email: string;
  department: string | null;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

function mapRequest(row: RequestRow): RegistrationRequestSummary {
  return {
    id: row.id,
    userId: row.user_id,
    email: row.email,
    fullName: row.full_name,
    requestedRole: row.requested_role,
    employeeId: row.employee_id,
    studentIdNumber: row.student_id_number,
    department: row.department,
    phone: row.phone,
    classSection: row.class_section,
    semester: row.semester,
    status: row.status,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
  };
}

function mapInvite(row: InviteRow): TeacherInviteSummary {
  return {
    id: row.id,
    email: row.email,
    department: row.department,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
    createdAt: row.created_at,
  };
}

function fail(error: string, status = 400): ActionResult<never> {
  return { ok: false, error, status };
}

function mapDbError(message: string): string {
  const lowered = message.toLowerCase();
  if (lowered.includes("duplicate key") || lowered.includes("unique")) {
    return "A profile with the same email or institutional ID already exists.";
  }
  return "Unable to complete this action. Please try again.";
}

const REQUEST_SELECT =
  "id, user_id, email, full_name, requested_role, employee_id, student_id_number, department, phone, class_section, semester, status, rejection_reason, created_at";

export async function listRegistrationRequestsAction(): Promise<
  ActionResult<RegistrationRequestSummary[]>
> {
  try {
    await requireTeacherGuard();
    const admin = createSupabaseAdminClient();

    const { data, error } = await admin
      .from("registration_requests")
      .select(REQUEST_SELECT)
      .eq("status", "pending")
      .order("created_at", { ascending: true });

    if (error) throw new Error(error.message);

    return {
      ok: true,
      data: (data ?? []).map((row) => mapRequest(row as RequestRow)),
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function listTeacherInvitesAction(): Promise<
  ActionResult<TeacherInviteSummary[]>
> {
  try {
    await requireTeacherGuard();
    const admin = createSupabaseAdminClient();

    const { data, error } = await admin
      .from("teacher_invites")
      .select("id, email, department, expires_at, used_at, created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw new Error(error.message);

    return {
      ok: true,
      data: (data ?? []).map((row) => mapInvite(row as InviteRow)),
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function approveStudentRegistrationAction(
  input: ApproveStudentRegistrationInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = approveStudentRegistrationSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        parsed.error.issues[0]?.message ?? "Invalid approval input.",
        400,
      );
    }

    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

    // Atomically claim the request so two teachers cannot approve it twice.
    const { data: claimed, error: claimError } = await admin
      .from("registration_requests")
      .update({
        status: "approved",
        reviewed_by: teacher.id,
        reviewed_at: now,
      })
      .eq("id", parsed.data.requestId)
      .eq("status", "pending")
      .eq("requested_role", "student")
      .select(REQUEST_SELECT)
      .maybeSingle();

    if (claimError) throw new Error(claimError.message);
    if (!claimed) {
      return fail(
        "This student registration is no longer pending. Refresh the queue.",
        409,
      );
    }

    const request = claimed as RequestRow;

    const { error: profileError } = await admin.from("profiles").insert({
      id: request.user_id,
      email: request.email,
      full_name: request.full_name,
      role: "student",
      student_id_number: request.student_id_number,
      department: request.department,
      phone: request.phone,
      semester: request.semester,
      class_section: request.class_section,
      created_by: teacher.id,
    });

    if (profileError) {
      await admin
        .from("registration_requests")
        .update({ status: "pending", reviewed_by: null, reviewed_at: null })
        .eq("id", request.id);
      return fail(mapDbError(profileError.message), 409);
    }

    if (parsed.data.classIds.length > 0) {
      const { error: enrollError } = await admin
        .from("class_enrollments")
        .insert(
          parsed.data.classIds.map((classId) => ({
            class_id: classId,
            student_id: request.user_id,
            assigned_by: teacher.id,
          })),
        );

      if (enrollError) {
        await admin.from("profiles").delete().eq("id", request.user_id);
        await admin
          .from("registration_requests")
          .update({ status: "pending", reviewed_by: null, reviewed_at: null })
          .eq("id", request.id);
        return fail(
          "Unable to enroll the student in the selected classes. The approval was rolled back.",
          400,
        );
      }
    }

    await admin.from("account_approvals").insert({
      request_id: request.id,
      reviewer_id: teacher.id,
      decision: "approved",
      notes: parsed.data.classIds.length
        ? `Approved with ${parsed.data.classIds.length} class enrollment(s).`
        : "Approved without class enrollment.",
    });

    revalidatePath("/teacher/approvals");
    revalidatePath("/teacher/students");
    revalidatePath("/teacher/classes");
    revalidatePath("/pending");

    return { ok: true, data: { id: request.user_id } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function approveTeacherRegistrationAction(
  input: ApproveTeacherRegistrationInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = approveTeacherRegistrationSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        parsed.error.issues[0]?.message ?? "Invalid approval input.",
        400,
      );
    }

    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

    const { data: claimed, error: claimError } = await admin
      .from("registration_requests")
      .update({
        status: "approved",
        reviewed_by: teacher.id,
        reviewed_at: now,
      })
      .eq("id", parsed.data.requestId)
      .eq("status", "pending")
      .eq("requested_role", "teacher")
      .select(REQUEST_SELECT)
      .maybeSingle();

    if (claimError) throw new Error(claimError.message);
    if (!claimed) {
      return fail(
        "This teacher registration is no longer pending. Refresh the queue.",
        409,
      );
    }

    const request = claimed as RequestRow;

    const { error: profileError } = await admin.from("profiles").insert({
      id: request.user_id,
      email: request.email,
      full_name: request.full_name,
      role: "teacher",
      employee_id: request.employee_id,
      department: request.department,
      phone: request.phone,
      created_by: teacher.id,
    });

    if (profileError) {
      await admin
        .from("registration_requests")
        .update({ status: "pending", reviewed_by: null, reviewed_at: null })
        .eq("id", request.id);
      return fail(mapDbError(profileError.message), 409);
    }

    await admin.from("account_approvals").insert({
      request_id: request.id,
      reviewer_id: teacher.id,
      decision: "approved",
      notes: "Teacher registration approved by an existing teacher.",
    });

    revalidatePath("/teacher/approvals");
    revalidatePath("/pending");

    return { ok: true, data: { id: request.user_id } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function rejectRegistrationAction(
  input: RejectRegistrationInput,
): Promise<ActionResult<void>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = rejectRegistrationSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        parsed.error.issues[0]?.message ?? "Invalid rejection input.",
        400,
      );
    }

    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

    const { data: claimed, error: claimError } = await admin
      .from("registration_requests")
      .update({
        status: "rejected",
        rejection_reason: parsed.data.reason,
        reviewed_by: teacher.id,
        reviewed_at: now,
      })
      .eq("id", parsed.data.requestId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (claimError) throw new Error(claimError.message);
    if (!claimed) {
      return fail(
        "This registration is no longer pending. Refresh the queue.",
        409,
      );
    }

    await admin.from("account_approvals").insert({
      request_id: parsed.data.requestId,
      reviewer_id: teacher.id,
      decision: "rejected",
      notes: parsed.data.reason,
    });

    revalidatePath("/teacher/approvals");
    revalidatePath("/pending");

    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export interface CreatedTeacherInvite {
  inviteUrl: string;
  emailSent: boolean;
  emailError?: string;
}

export async function createTeacherInviteAction(
  input: TeacherInviteInput,
): Promise<ActionResult<CreatedTeacherInvite>> {
  try {
    const teacher = await requireTeacherGuard();
    const parsed = teacherInviteSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        parsed.error.issues[0]?.message ?? "Invalid invitation input.",
        400,
      );
    }

    const admin = createSupabaseAdminClient();
    const email = parsed.data.email;

    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (existingProfile) {
      return fail("An account with this email already exists.", 409);
    }

    const { data: existingRequest } = await admin
      .from("registration_requests")
      .select("id")
      .eq("email", email)
      .limit(1);
    if (existingRequest && existingRequest.length > 0) {
      return fail(
        "A registration for this email is already on file (pending, approved, or rejected).",
        409,
      );
    }

    const { data: activeInviteRows } = await admin
      .from("teacher_invites")
      .select("id")
      .eq("email", email)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .limit(1);
    if (activeInviteRows && activeInviteRows.length > 0) {
      return fail(
        "An active invitation already exists for this email. Revoke it before creating a new one.",
        409,
      );
    }

    const token = generateInviteToken();
    const expiresAt = new Date(
      Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000,
    ).toISOString();

    const { error: insertError } = await admin.from("teacher_invites").insert({
      email,
      token_hash: hashInviteToken(token),
      department: parsed.data.department,
      created_by: teacher.id,
      expires_at: expiresAt,
    });

    if (insertError) {
      return fail(mapDbError(insertError.message), 400);
    }

    let requestHeaders: Headers | null = null;
    try {
      requestHeaders = await headers();
    } catch {
      requestHeaders = null;
    }
    const appUrl = getAppBaseUrl(requestHeaders);

    const inviteUrl = `${appUrl}/register?invite=${encodeURIComponent(
      token,
    )}&email=${encodeURIComponent(email)}&department=${encodeURIComponent(
      parsed.data.department,
    )}`;

    const content = buildTeacherInviteEmail({
      inviteeEmail: email,
      department: parsed.data.department,
      inviterName: teacher.fullName,
      inviteUrl,
      expiresInHours: INVITE_TTL_HOURS,
    });

    const emailResult = await sendEmailWithResend({
      to: email,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });

    revalidatePath("/teacher/approvals");

    return {
      ok: true,
      data: {
        inviteUrl,
        emailSent: emailResult.ok,
        emailError: emailResult.ok ? undefined : emailResult.error,
      },
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function revokeTeacherInviteAction(
  inviteId: string,
): Promise<ActionResult<void>> {
  try {
    await requireTeacherGuard();
    const admin = createSupabaseAdminClient();

    const { data: revoked, error } = await admin
      .from("teacher_invites")
      .update({ used_at: new Date().toISOString() })
      .eq("id", inviteId)
      .is("used_at", null)
      .select("id")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!revoked) {
      return fail("Invitation not found or already revoked.", 404);
    }

    revalidatePath("/teacher/approvals");
    return { ok: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}
