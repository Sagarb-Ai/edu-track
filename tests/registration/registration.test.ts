import { describe, expect, it } from "vitest";
import {
  approveStudentRegistrationSchema,
  approveTeacherRegistrationSchema,
  rejectRegistrationSchema,
  studentRegistrationSchema,
  teacherInviteSchema,
  teacherRegistrationSchema,
} from "@/lib/validations/registration";
import { generateInviteToken, hashInviteToken } from "@/lib/security/invite-token";

const validStudent = {
  fullName: "Alex Rivera",
  studentIdNumber: "cs23045",
  email: "Alex@EduTrack.local",
  department: "Computer Science",
  classSection: "CS-3A",
  semester: "Semester 3" as const,
  phone: "+91 98765 43210",
  password: "Str0ng!Passw0rd",
  confirmPassword: "Str0ng!Passw0rd",
};

const validTeacher = {
  fullName: "Dr. Jane Doe",
  employeeId: "emp-1024",
  email: "Jane@EduTrack.local",
  department: "Computer Science",
  phone: "+91 98765 43210",
  password: "Str0ng!Passw0rd",
  confirmPassword: "Str0ng!Passw0rd",
  inviteToken: "abcdefghijklmnopqrstuvwxyz012345",
};

describe("Registration validation", () => {
  it("accepts a valid student and normalizes email and USN", () => {
    const parsed = studentRegistrationSchema.safeParse(validStudent);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("alex@edutrack.local");
      expect(parsed.data.studentIdNumber).toBe("CS23045");
    }
  });

  it("accepts a valid teacher and normalizes email and employee ID", () => {
    const parsed = teacherRegistrationSchema.safeParse(validTeacher);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("jane@edutrack.local");
      expect(parsed.data.employeeId).toBe("EMP-1024");
    }
  });

  it("rejects invalid emails", () => {
    const parsed = studentRegistrationSchema.safeParse({
      ...validStudent,
      email: "not-an-email",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects weak passwords and mismatched confirmation", () => {
    const weak = studentRegistrationSchema.safeParse({
      ...validStudent,
      password: "short",
      confirmPassword: "short",
    });
    expect(weak.success).toBe(false);

    const mismatch = studentRegistrationSchema.safeParse({
      ...validStudent,
      confirmPassword: "Different!Passw0rd",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(
        mismatch.error.issues.some(
          (issue) => issue.path[0] === "confirmPassword",
        ),
      ).toBe(true);
    }
  });

  it("rejects a client-supplied role thanks to strict object validation", () => {
    const parsed = studentRegistrationSchema.safeParse({
      ...validStudent,
      role: "teacher",
    });
    expect(parsed.success).toBe(false);
  });

  it("requires an invitation token for teacher registration", () => {
    const parsed = teacherRegistrationSchema.safeParse({
      ...validTeacher,
      inviteToken: "",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("Invite token security", () => {
  it("generates high-entropy, URL-safe tokens", () => {
    const a = generateInviteToken();
    const b = generateInviteToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThan(30);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("hashes deterministically and only the hash is stored", () => {
    const token = generateInviteToken();
    const hash = hashInviteToken(token);
    expect(hash).toBe(hashInviteToken(token));
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toBe(token);
    expect(hashInviteToken(`${token}x`)).not.toBe(hash);
  });

  it("enforces phone format and full password complexity rules", () => {
    expect(
      studentRegistrationSchema.safeParse({
        ...validStudent,
        phone: "123",
      }).success,
    ).toBe(false);

    for (const badPassword of [
      "lowercase1!", // no uppercase
      "UPPERCASE1!", // no lowercase
      "NoDigitsHere!", // no digit
      "NoSymbols123", // no symbol
    ]) {
      expect(
        studentRegistrationSchema.safeParse({
          ...validStudent,
          password: badPassword,
          confirmPassword: badPassword,
        }).success,
      ).toBe(false);
    }
  });

  it("rejects client-supplied role on teacherRegistrationSchema and validates approval/invite schemas", () => {
    expect(
      teacherRegistrationSchema.safeParse({
        ...validTeacher,
        role: "teacher",
      }).success,
    ).toBe(false);

    const requestId = "11111111-1111-4111-8111-111111111111";
    const classId = "22222222-2222-4222-8222-222222222222";

    expect(
      approveStudentRegistrationSchema.safeParse({
        requestId,
        classIds: [classId],
      }).success,
    ).toBe(true);
    expect(
      approveTeacherRegistrationSchema.safeParse({
        requestId,
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      rejectRegistrationSchema.safeParse({
        requestId,
        reason: "No",
      }).success,
    ).toBe(false);

    const parsedInvite = teacherInviteSchema.safeParse({
      email: "Faculty@EduTrack.local",
      department: "Computer Science",
    });
    expect(parsedInvite.success).toBe(true);
    if (parsedInvite.success) {
      expect(parsedInvite.data.email).toBe("faculty@edutrack.local");
    }
  });
});
