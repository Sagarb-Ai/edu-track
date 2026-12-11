import { z } from "zod";

/**
 * Shared registration validation.
 *
 * These schemas are used on the client for UX and re-run on the server as the
 * authoritative check. They deliberately do not contain a `role` field; the
 * requested role is decided by which server action is invoked.
 */

export const SEMESTER_OPTIONS = [
  "Semester 1",
  "Semester 2",
  "Semester 3",
  "Semester 4",
  "Semester 5",
  "Semester 6",
  "Semester 7",
  "Semester 8",
] as const;

const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Full name must be at least 2 characters")
  .max(120, "Full name is too long")
  .regex(
    /^[\p{L}\p{M}]/u,
    "Full name must start with a letter",
  );

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .email("Enter a valid email address")
  .max(254, "Email is too long");

const phoneSchema = z
  .string()
  .trim()
  .min(7, "Phone number is required")
  .max(20, "Phone number is too long")
  .regex(/^\+?[0-9][0-9\s-]{5,18}$/, "Enter a valid phone number");

const departmentSchema = z
  .string()
  .trim()
  .min(2, "Department is required")
  .max(80, "Department name is too long");

const institutionalIdSchema = (label: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .min(2, `${label} is required`)
    .max(40, `${label} is too long`)
    .regex(
      /^[A-Z0-9][A-Z0-9_-]{1,39}$/,
      `${label} may only contain letters, numbers, hyphens, and underscores`,
    );

const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password is too long")
  .regex(/[a-z]/, "Password must include a lowercase letter")
  .regex(/[A-Z]/, "Password must include an uppercase letter")
  .regex(/[0-9]/, "Password must include a number")
  .regex(/[^A-Za-z0-9]/, "Password must include a symbol");

const confirmPasswordSchema = z
  .string()
  .min(1, "Please confirm your password")
  .max(128, "Password is too long");

const passwordsMatch = (data: {
  password: string;
  confirmPassword: string;
}) => data.password === data.confirmPassword;

const passwordMismatch = {
  message: "Passwords do not match",
  path: ["confirmPassword"],
};

export const teacherRegistrationSchema = z
  .object({
    fullName: fullNameSchema,
    employeeId: institutionalIdSchema("Employee ID"),
    email: emailSchema,
    department: departmentSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: confirmPasswordSchema,
    inviteToken: z
      .string()
      .trim()
      .min(10, "A valid teacher invitation is required"),
  })
  .strict()
  .refine(passwordsMatch, passwordMismatch);

export const studentRegistrationSchema = z
  .object({
    fullName: fullNameSchema,
    studentIdNumber: institutionalIdSchema("USN / Student ID"),
    email: emailSchema,
    department: departmentSchema,
    classSection: z
      .string()
      .trim()
      .min(1, "Class / section is required")
      .max(40, "Class / section is too long"),
    semester: z.enum(SEMESTER_OPTIONS, {
      message: "Select a valid semester",
    }),
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: confirmPasswordSchema,
  })
  .strict()
  .refine(passwordsMatch, passwordMismatch);

export const approveStudentRegistrationSchema = z
  .object({
    requestId: z.string().uuid("Invalid registration request"),
    classIds: z.array(z.string().uuid()).default([]),
  })
  .strict();

export const approveTeacherRegistrationSchema = z
  .object({
    requestId: z.string().uuid("Invalid registration request"),
  })
  .strict();

export const rejectRegistrationSchema = z
  .object({
    requestId: z.string().uuid("Invalid registration request"),
    reason: z
      .string()
      .trim()
      .min(3, "Provide a short rejection reason")
      .max(400, "Rejection reason is too long"),
  })
  .strict();

export const teacherInviteSchema = z
  .object({
    email: emailSchema,
    department: departmentSchema,
  })
  .strict();

export type TeacherRegistrationInput = z.infer<
  typeof teacherRegistrationSchema
>;
export type StudentRegistrationInput = z.infer<
  typeof studentRegistrationSchema
>;
export type ApproveStudentRegistrationInput = z.infer<
  typeof approveStudentRegistrationSchema
>;
export type ApproveTeacherRegistrationInput = z.infer<
  typeof approveTeacherRegistrationSchema
>;
export type RejectRegistrationInput = z.infer<
  typeof rejectRegistrationSchema
>;
export type TeacherInviteInput = z.infer<typeof teacherInviteSchema>;
