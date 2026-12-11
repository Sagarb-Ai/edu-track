import { z } from "zod";

export const createStudentSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  studentIdNumber: z
    .string()
    .trim()
    .min(2, "Student ID is required")
    .max(40, "Student ID is too long"),
  department: z
    .string()
    .trim()
    .min(2, "Department is required")
    .max(80, "Department name is too long"),
  classIds: z.array(z.string().uuid()).default([]),
});

export const updateStudentSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  studentIdNumber: z
    .string()
    .trim()
    .min(2, "Student ID is required")
    .max(40, "Student ID is too long"),
  department: z
    .string()
    .trim()
    .min(2, "Department is required")
    .max(80, "Department name is too long"),
});

export const classSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(2, "Class code is required").max(32),
  name: z.string().trim().min(2, "Class name is required").max(120),
  academicYear: z.string().trim().min(4, "Academic year is required").max(20),
  semester: z.string().trim().min(1, "Semester is required").max(40),
  description: z.string().trim().max(400).optional().or(z.literal("")),
});

export const subjectSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(2, "Subject code is required").max(32),
  name: z.string().trim().min(2, "Subject name is required").max(120),
  classId: z.string().uuid().nullable().optional(),
  credits: z
    .number()
    .int("Credits must be a whole number")
    .min(1, "Credits must be at least 1")
    .max(12, "Credits cannot exceed 12"),
  description: z.string().trim().max(400).optional().or(z.literal("")),
});

export const assignStudentsToClassSchema = z.object({
  classId: z.string().uuid(),
  studentIds: z.array(z.string().uuid()),
});

export const assignTeachersToSubjectSchema = z.object({
  subjectId: z.string().uuid(),
  teacherIds: z.array(z.string().uuid()),
});

export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
export type ClassInput = z.infer<typeof classSchema>;
export type SubjectInput = z.infer<typeof subjectSchema>;
export type AssignStudentsToClassInput = z.infer<typeof assignStudentsToClassSchema>;
export type AssignTeachersToSubjectInput = z.infer<typeof assignTeachersToSubjectSchema>;
