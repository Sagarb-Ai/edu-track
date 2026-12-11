import type { UserRole } from "@/types/attendance";

export function isValidUserRole(role: unknown): role is UserRole {
  return role === "teacher" || role === "student";
}

export function getRoleHomePath(role: UserRole): string {
  return role === "teacher" ? "/teacher" : "/student";
}
