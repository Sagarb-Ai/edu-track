import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuthenticatedProfile = vi.fn();
const mockAdminCreateUser = vi.fn();
const mockAdminDeleteUser = vi.fn();
const mockAdminFrom = vi.fn();
const mockServerFrom = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedProfile: () => mockGetAuthenticatedProfile(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        createUser: mockAdminCreateUser,
        deleteUser: mockAdminDeleteUser,
      },
    },
    from: mockAdminFrom,
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: mockServerFrom,
  }),
}));

import {
  createStudentAction,
  deleteStudentAction,
  updateStudentAction,
} from "@/lib/actions/teacher-students";
import {
  assignStudentsToClassAction,
  createClassAction,
  deleteClassAction,
} from "@/lib/actions/teacher-classes";
import {
  assignTeachersToSubjectAction,
  createSubjectAction,
  deleteSubjectAction,
} from "@/lib/actions/teacher-subjects";

const TEACHER_PROFILE = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "teacher@edutrack.local",
  fullName: "Dr. Elena Vance",
  role: "teacher" as const,
  studentIdNumber: null,
  department: "Computer Science",
  createdAt: "2026-01-01",
};

const STUDENT_PROFILE = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "student1@edutrack.local",
  fullName: "Alex Rivera",
  role: "student" as const,
  studentIdNumber: "CS23041",
  department: "Computer Science",
  createdAt: "2026-01-01",
};

describe("Phase 3 Teacher CRUD & Student Read-Only Restrictions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows teacher to create, update, and delete a student with validation", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(TEACHER_PROFILE);

    const newStudentId = "33333333-3333-4333-8333-333333333333";
    mockAdminCreateUser.mockResolvedValue({
      data: { user: { id: newStudentId } },
      error: null,
    });
    mockAdminFrom.mockReturnValue({
      insert: vi.fn().mockResolvedValue({ error: null }),
    });

    const created = await createStudentAction({
      fullName: "Jordan Lee",
      email: "jordan@edutrack.local",
      password: "Password123!",
      studentIdNumber: "CS23099",
      department: "Computer Science",
      classIds: [],
    });

    expect(created).toEqual({ ok: true, data: { id: newStudentId } });

    const eqRole = vi.fn().mockResolvedValue({ error: null });
    const eqId = vi.fn(() => ({ eq: eqRole }));
    const updateFn = vi.fn(() => ({ eq: eqId }));
    mockServerFrom.mockReturnValue({ update: updateFn });

    const updated = await updateStudentAction({
      id: newStudentId,
      fullName: "Jordan M. Lee",
      studentIdNumber: "CS23099",
      department: "Data Science",
    });
    expect(updated).toEqual({ ok: true, data: undefined });

    mockAdminFrom.mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id: newStudentId, role: "student" },
            error: null,
          }),
        })),
      })),
    });
    mockAdminDeleteUser.mockResolvedValue({ error: null });

    const deleted = await deleteStudentAction(newStudentId);
    expect(deleted).toEqual({ ok: true, data: undefined });
  });

  it("rolls back auth user if profile insertion fails during student creation", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(TEACHER_PROFILE);
    const tempId = "44444444-4444-4444-8444-444444444444";
    mockAdminCreateUser.mockResolvedValue({
      data: { user: { id: tempId } },
      error: null,
    });
    mockAdminFrom.mockReturnValue({
      insert: vi.fn().mockResolvedValue({ error: { message: "duplicate key" } }),
    });
    mockAdminDeleteUser.mockResolvedValue({ error: null });

    const res = await createStudentAction({
      fullName: "Jordan Lee",
      email: "jordan@edutrack.local",
      password: "Password123!",
      studentIdNumber: "CS23099",
      department: "CS",
      classIds: [],
    });

    expect(res.ok).toBe(false);
    expect(mockAdminDeleteUser).toHaveBeenCalledWith(tempId);
  });

  it("allows teacher to create/delete classes & subjects and manage assignments", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(TEACHER_PROFILE);

    const classId = "55555555-5555-4555-8555-555555555555";
    const subjectId = "66666666-6666-4666-8666-666666666666";

    mockServerFrom.mockReturnValue({
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({ data: { id: classId }, error: null }),
        })),
      })),
    });

    const clsRes = await createClassAction({
      code: "CS-2026-A",
      name: "CS Cohort A",
      academicYear: "2026-2027",
      semester: "Semester 5",
      description: "",
    });
    expect(clsRes).toEqual({ ok: true, data: { id: classId } });

    mockServerFrom.mockReturnValue({
      delete: vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) })),
      insert: vi.fn().mockResolvedValue({ error: null }),
    });

    const enrollRes = await assignStudentsToClassAction({
      classId,
      studentIds: [STUDENT_PROFILE.id],
    });
    expect(enrollRes.ok).toBe(true);

    const assignTeacherRes = await assignTeachersToSubjectAction({
      subjectId,
      teacherIds: [TEACHER_PROFILE.id],
    });
    expect(assignTeacherRes.ok).toBe(true);
  });

  it("blocks students from creating, updating, or deleting students, classes, subjects, or assignments (403)", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT_PROFILE);

    const attempts = await Promise.all([
      createStudentAction({
        fullName: "Evil User",
        email: "evil@edutrack.local",
        password: "Password123!",
        studentIdNumber: "CS999",
        department: "CS",
        classIds: [],
      }),
      updateStudentAction({
        id: STUDENT_PROFILE.id,
        fullName: "Edited Self",
        studentIdNumber: "CS23041",
        department: "CS",
      }),
      deleteStudentAction(STUDENT_PROFILE.id),
      createClassAction({
        code: "HACK-1",
        name: "Hack Class",
        academicYear: "2026",
        semester: "1",
        description: "",
      }),
      deleteClassAction("55555555-5555-4555-8555-555555555555"),
      createSubjectAction({
        code: "HACK-101",
        name: "Hack Subject",
        classId: null,
        credits: 3,
        description: "",
      }),
      deleteSubjectAction("66666666-6666-4666-8666-666666666666"),
      assignStudentsToClassAction({
        classId: "55555555-5555-4555-8555-555555555555",
        studentIds: [STUDENT_PROFILE.id],
      }),
      assignTeachersToSubjectAction({
        subjectId: "66666666-6666-4666-8666-666666666666",
        teacherIds: [TEACHER_PROFILE.id],
      }),
    ]);

    for (const res of attempts) {
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.status).toBe(403);
      }
    }
    expect(mockAdminCreateUser).not.toHaveBeenCalled();
    expect(mockAdminDeleteUser).not.toHaveBeenCalled();
  });
});
