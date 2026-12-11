"use server";

import { z } from "zod";
import {
  isSupabaseConfigured,
  isSupabaseServiceRoleConfigured,
} from "@/lib/supabase/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashInviteToken } from "@/lib/security/invite-token";
import {
  studentRegistrationSchema,
  teacherRegistrationSchema,
  type StudentRegistrationInput,
  type TeacherRegistrationInput,
} from "@/lib/validations/registration";
import { toActionError, type ActionResult } from "./action-result";

export interface RegistrationResultData {
  email: string;
  status: "pending";
}

const REGISTRATION_RATE_LIMIT = { windowMs: 60_000, max: 3 };

function fieldErrorsFromZod(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in fieldErrors)) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

function fail(
  error: string,
  status = 400,
  fieldErrors?: Record<string, string>,
): ActionResult<never> {
  return { ok: false, error, status, fieldErrors };
}

function allowedEmailDomains(): string[] {
  return (process.env.ALLOWED_EMAIL_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

function isEmailDomainAllowed(email: string): boolean {
  const domains = allowedEmailDomains();
  if (domains.length === 0) return true;
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  return domains.some((d) => domain === d || domain.endsWith(`.${d}`));
}

function rateLimitMessage(retryAfterMs: number): string {
  const seconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return `Too many registration attempts. Please try again in ${seconds}s.`;
}

async function findDuplicate(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  input: {
    email: string;
    employeeId?: string | null;
    studentIdNumber?: string | null;
  },
): Promise<{ field: string; message: string } | null> {
  const { data: byEmail } = await admin
    .from("profiles")
    .select("id")
    .eq("email", input.email)
    .maybeSingle();
  if (byEmail) {
    return {
      field: "email",
      message: "An account with this email already exists. Sign in instead.",
    };
  }

  const { data: existingByEmailRows } = await admin
    .from("registration_requests")
    .select("id, status")
    .eq("email", input.email)
    .order("created_at", { ascending: false })
    .limit(1);
  const existingByEmail = existingByEmailRows?.[0];
  if (existingByEmail) {
    return {
      field: "email",
      message:
        existingByEmail.status === "rejected"
          ? "A previous registration for this email was rejected. Contact faculty to request reconsideration."
          : "A registration for this email is already pending or approved. Check your status or contact faculty.",
    };
  }

  if (input.employeeId) {
    const { data: byEmployee } = await admin
      .from("profiles")
      .select("id")
      .eq("employee_id", input.employeeId)
      .maybeSingle();
    if (byEmployee) {
      return {
        field: "employeeId",
        message: "This Employee ID is already registered.",
      };
    }

    const { data: pendingByEmployeeRows } = await admin
      .from("registration_requests")
      .select("id")
      .eq("employee_id", input.employeeId)
      .limit(1);
    if (pendingByEmployeeRows?.[0]) {
      return {
        field: "employeeId",
        message: "This Employee ID already has a registration on file.",
      };
    }
  }

  if (input.studentIdNumber) {
    const { data: byStudentId } = await admin
      .from("profiles")
      .select("id")
      .eq("student_id_number", input.studentIdNumber)
      .maybeSingle();
    if (byStudentId) {
      return {
        field: "studentIdNumber",
        message: "This USN / Student ID is already registered.",
      };
    }

    const { data: existingByStudentIdRows } = await admin
      .from("registration_requests")
      .select("id")
      .eq("student_id_number", input.studentIdNumber)
      .limit(1);
    if (existingByStudentIdRows?.[0]) {
      return {
        field: "studentIdNumber",
        message: "This USN / Student ID already has a registration on file.",
      };
    }
  }

  return null;
}

function mapAuthError(message: string): string {
  const lowered = message.toLowerCase();
  if (
    lowered.includes("already") ||
    lowered.includes("registered") ||
    lowered.includes("exists")
  ) {
    return "An account with this email already exists. Sign in instead.";
  }
  if (lowered.includes("password")) {
    return "The password does not meet the authentication provider requirements.";
  }
  return "Unable to create your account right now. Please try again.";
}

function mapDbError(message: string): string {
  const lowered = message.toLowerCase();
  if (lowered.includes("duplicate key") || lowered.includes("unique")) {
    return "A matching account or registration already exists.";
  }
  return "Unable to save your registration. Please try again.";
}

function ensureConfigured(): ActionResult<never> | null {
  if (!isSupabaseConfigured() || !isSupabaseServiceRoleConfigured()) {
    return fail(
      "Registration is unavailable because Supabase is not configured on the server.",
      503,
    );
  }
  return null;
}

export async function registerStudentAction(
  input: StudentRegistrationInput,
): Promise<ActionResult<RegistrationResultData>> {
  try {
    const parsed = studentRegistrationSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        "Please correct the highlighted fields.",
        400,
        fieldErrorsFromZod(parsed.error),
      );
    }

    const configError = ensureConfigured();
    if (configError) return configError;

    const data = parsed.data;
    if (!isEmailDomainAllowed(data.email)) {
      return fail(
        "Registration is restricted to institutional email addresses.",
        400,
        { email: "Use your institutional email address." },
      );
    }

    const limit = checkRateLimit(
      `registration:${data.email}`,
      REGISTRATION_RATE_LIMIT,
    );
    if (!limit.allowed) {
      return fail(rateLimitMessage(limit.retryAfterMs), 429);
    }

    const admin = createSupabaseAdminClient();

    const duplicate = await findDuplicate(admin, {
      email: data.email,
      studentIdNumber: data.studentIdNumber,
    });
    if (duplicate) {
      return fail(duplicate.message, 409, {
        [duplicate.field]: duplicate.message,
      });
    }

    const { data: created, error: authError } =
      await admin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: data.fullName },
      });

    if (authError || !created.user) {
      return fail(
        mapAuthError(authError?.message ?? ""),
        400,
        { email: mapAuthError(authError?.message ?? "") },
      );
    }

    const userId = created.user.id;

    const { error: requestError } = await admin
      .from("registration_requests")
      .insert({
        user_id: userId,
        email: data.email,
        full_name: data.fullName,
        requested_role: "student",
        student_id_number: data.studentIdNumber,
        department: data.department,
        phone: data.phone,
        class_section: data.classSection,
        semester: data.semester,
        status: "pending",
      });

    if (requestError) {
      await admin.auth.admin.deleteUser(userId);
      return fail(mapDbError(requestError.message), 400);
    }

    return { ok: true, data: { email: data.email, status: "pending" } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function registerTeacherAction(
  input: TeacherRegistrationInput,
): Promise<ActionResult<RegistrationResultData>> {
  try {
    const parsed = teacherRegistrationSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        "Please correct the highlighted fields.",
        400,
        fieldErrorsFromZod(parsed.error),
      );
    }

    const configError = ensureConfigured();
    if (configError) return configError;

    const data = parsed.data;
    if (!isEmailDomainAllowed(data.email)) {
      return fail(
        "Registration is restricted to institutional email addresses.",
        400,
        { email: "Use your institutional email address." },
      );
    }

    const limit = checkRateLimit(
      `registration:${data.email}`,
      REGISTRATION_RATE_LIMIT,
    );
    if (!limit.allowed) {
      return fail(rateLimitMessage(limit.retryAfterMs), 429);
    }

    const admin = createSupabaseAdminClient();

    const tokenHash = hashInviteToken(data.inviteToken);
    const { data: invite, error: inviteError } = await admin
      .from("teacher_invites")
      .select("id, email, expires_at, used_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (inviteError) throw new Error(inviteError.message);

    const inviteValid =
      invite &&
      !invite.used_at &&
      new Date(invite.expires_at).getTime() > Date.now() &&
      invite.email.trim().toLowerCase() === data.email;

    if (!inviteValid) {
      return fail(
        "This teacher invitation is invalid, expired, or does not match this email. Ask an approved teacher for a new invitation.",
        400,
        { inviteToken: "Invalid or expired invitation." },
      );
    }

    const duplicate = await findDuplicate(admin, {
      email: data.email,
      employeeId: data.employeeId,
    });
    if (duplicate) {
      return fail(duplicate.message, 409, {
        [duplicate.field]: duplicate.message,
      });
    }

    const { data: created, error: authError } =
      await admin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: data.fullName },
      });

    if (authError || !created.user) {
      return fail(
        mapAuthError(authError?.message ?? ""),
        400,
        { email: mapAuthError(authError?.message ?? "") },
      );
    }

    const userId = created.user.id;

    const { error: requestError } = await admin
      .from("registration_requests")
      .insert({
        user_id: userId,
        email: data.email,
        full_name: data.fullName,
        requested_role: "teacher",
        employee_id: data.employeeId,
        department: data.department,
        phone: data.phone,
        status: "pending",
        invite_id: invite.id,
      });

    if (requestError) {
      await admin.auth.admin.deleteUser(userId);
      return fail(mapDbError(requestError.message), 400);
    }

    const { data: claimed, error: claimError } = await admin
      .from("teacher_invites")
      .update({ used_at: new Date().toISOString() })
      .eq("id", invite.id)
      .is("used_at", null)
      .select("id")
      .maybeSingle();

    if (claimError || !claimed) {
      // Another request consumed the invite first; roll back the partial account.
      await admin
        .from("registration_requests")
        .delete()
        .eq("user_id", userId);
      await admin.auth.admin.deleteUser(userId);
      return fail(
        "This invitation has already been used. Ask an approved teacher for a new invitation.",
        409,
        { inviteToken: "Invitation already used." },
      );
    }

    return { ok: true, data: { email: data.email, status: "pending" } };
  } catch (err) {
    return toActionError(err);
  }
}
