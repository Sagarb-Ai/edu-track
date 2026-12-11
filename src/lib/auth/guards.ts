import "server-only";
import { getAuthenticatedProfile } from "./session";
import type { UserProfile } from "@/types/academic";
import type { UserRole } from "@/types/attendance";

export class AuthGuardError extends Error {
  readonly status: 401 | 403;

  constructor(status: 401 | 403, message: string) {
    super(message);
    this.name = "AuthGuardError";
    this.status = status;
  }
}

export async function requireRoleGuard(expectedRole: UserRole): Promise<UserProfile> {
  const profile = await getAuthenticatedProfile();

  if (!profile) {
    throw new AuthGuardError(401, "Authentication required.");
  }

  if (profile.role !== expectedRole) {
    throw new AuthGuardError(
      403,
      `Forbidden: ${expectedRole} role required for this operation.`,
    );
  }

  return profile;
}

export function requireTeacherGuard(): Promise<UserProfile> {
  return requireRoleGuard("teacher");
}

export function requireStudentGuard(): Promise<UserProfile> {
  return requireRoleGuard("student");
}
