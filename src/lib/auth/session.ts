import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { RegistrationRequestSummary, UserProfile } from "@/types/academic";
import type { UserRole } from "@/types/attendance";

import { isValidUserRole, getRoleHomePath } from "./session-helpers";

export { isValidUserRole, getRoleHomePath };

/**
 * Verifies the current authenticated user on the server using supabase.auth.getUser()
 * and fetches their authoritative profile & role from public.profiles.
 */
export async function getAuthenticatedProfile(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  let user = null;
  let authError: unknown = null;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
    authError = result.error;
  } catch (err) {
    authError = err;
  }

  if (authError || !user) {
    return null;
  }

  const baseColumns =
    "id, email, full_name, role, student_id_number, department, created_at";
  const extendedColumns =
    "id, email, full_name, role, student_id_number, department, employee_id, phone, semester, class_section, created_at";

  let response = await supabase
    .from("profiles")
    .select(extendedColumns)
    .eq("id", user.id)
    .maybeSingle();

  // Fall back to the pre-registration column set if the Phase 7 migration has
  // not been applied yet, so existing logins are never broken.
  if (response.error) {
    response = await supabase
      .from("profiles")
      .select(baseColumns)
      .eq("id", user.id)
      .maybeSingle();
  }

  const profile = response.data;

  if (response.error || !profile || !isValidUserRole(profile.role)) {
    return null;
  }

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role,
    studentIdNumber: profile.student_id_number,
    department: profile.department,
    employeeId: profile.employee_id ?? null,
    phone: profile.phone ?? null,
    semester: profile.semester ?? null,
    classSection: profile.class_section ?? null,
    createdAt: profile.created_at,
  };
}

/**
 * Returns the registration request status for the current auth user, or null
 * when there is no request (or the user is not authenticated). Pending users
 * have no profile row, so this is what routes them to /pending.
 */
export async function getRegistrationRequestStatus(): Promise<
  RegistrationRequestSummary | null
> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from("registration_requests")
    .select(
      "id, user_id, email, full_name, requested_role, employee_id, student_id_number, department, phone, class_section, semester, status, rejection_reason, created_at",
    )
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    id: data.id,
    userId: data.user_id,
    email: data.email,
    fullName: data.full_name,
    requestedRole: data.requested_role,
    employeeId: data.employee_id,
    studentIdNumber: data.student_id_number,
    department: data.department,
    phone: data.phone,
    classSection: data.class_section,
    semester: data.semester,
    status: data.status,
    rejectionReason: data.rejection_reason,
    createdAt: data.created_at,
  };
}

/**
 * Server-side route protection for Server Components and layouts.
 * Redirects unauthenticated users to /login and role-mismatched users to their own dashboard.
 */
export async function requireAuth(expectedRole?: UserRole): Promise<UserProfile> {
  const profile = await getAuthenticatedProfile();

  if (!profile) {
    const request = await getRegistrationRequestStatus();
    if (
      request &&
      (request.status === "pending" || request.status === "rejected")
    ) {
      redirect("/pending");
    }
    redirect("/login");
  }

  if (expectedRole && profile.role !== expectedRole) {
    redirect(getRoleHomePath(profile.role));
  }

  return profile;
}
