import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuthenticatedProfile = vi.fn();
const mockServerFrom = vi.fn();
const mockDispatchAlerts = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedProfile: () => mockGetAuthenticatedProfile(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: mockServerFrom,
  }),
}));

vi.mock("@/lib/notifications/low-attendance-service", () => ({
  dispatchLowAttendanceAlerts: (...args: unknown[]) => mockDispatchAlerts(...args),
}));

import {
  closeAttendanceSessionAction,
  createAttendanceSessionAction,
  saveAttendanceAction,
} from "@/lib/actions/teacher-attendance";

const TEACHER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "teacher@edutrack.local",
  fullName: "Dr. Vance",
  role: "teacher" as const,
  studentIdNumber: null,
  department: "CS",
  createdAt: "2026-01-01",
};

const STUDENT = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "student1@edutrack.local",
  fullName: "Alex Rivera",
  role: "student" as const,
  studentIdNumber: "CS23041",
  department: "CS",
  createdAt: "2026-01-01",
};

const SESSION_ID = "77777777-7777-4777-8777-777777777777";
const CLASS_ID = "55555555-5555-4555-8555-555555555555";
const SUBJECT_ID = "66666666-6666-4666-8666-666666666666";

describe("Phase 4 Attendance Permissions & Duplicate Prevention", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks students from creating, saving, or closing attendance sessions (403)", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);

    const createRes = await createAttendanceSessionAction({
      classId: CLASS_ID,
      subjectId: SUBJECT_ID,
      sessionDate: "2026-10-05",
      topic: "Unauthorized",
    });
    expect(createRes.ok).toBe(false);
    if (!createRes.ok) expect(createRes.status).toBe(403);

    const saveRes = await saveAttendanceAction({
      sessionId: SESSION_ID,
      records: [{ studentId: STUDENT.id, status: "present" }],
    });
    expect(saveRes.ok).toBe(false);
    if (!saveRes.ok) expect(saveRes.status).toBe(403);

    const closeRes = await closeAttendanceSessionAction(SESSION_ID);
    expect(closeRes.ok).toBe(false);
    if (!closeRes.ok) expect(closeRes.status).toBe(403);
  });

  it("rejects duplicate student marks in saveAttendanceAction payload", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(TEACHER);

    const res = await saveAttendanceAction({
      sessionId: SESSION_ID,
      records: [
        { studentId: STUDENT.id, status: "present" },
        { studentId: STUDENT.id, status: "absent" },
      ],
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toContain("Duplicate student attendance entry");
    }
  });

  it("allows teacher to save enrolled students via upsert and close session when all marked", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(TEACHER);
    mockDispatchAlerts.mockResolvedValue({});

    const upsertMock = vi.fn().mockResolvedValue({ error: null });

    mockServerFrom.mockImplementation((table: string) => {
      if (table === "attendance_sessions") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: SESSION_ID, class_id: CLASS_ID, status: "open" },
                error: null,
              }),
            })),
          })),
          update: vi.fn(() => ({
            eq: vi.fn().mockResolvedValue({ error: null }),
          })),
        };
      }
      if (table === "class_enrollments") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn().mockResolvedValue({
              data: [{ student_id: STUDENT.id }],
              error: null,
            }),
          })),
        };
      }
      if (table === "attendance_records") {
        return {
          upsert: upsertMock,
          select: vi.fn(() => ({
            eq: vi.fn().mockResolvedValue({
              data: [{ student_id: STUDENT.id }],
              error: null,
            }),
          })),
        };
      }
      return {};
    });

    const saveRes = await saveAttendanceAction({
      sessionId: SESSION_ID,
      records: [{ studentId: STUDENT.id, status: "present" }],
    });
    expect(saveRes).toEqual({ ok: true, data: { savedCount: 1 } });
    expect(upsertMock).toHaveBeenCalledWith(
      expect.any(Array),
      { onConflict: "session_id,student_id" },
    );

    const closeRes = await closeAttendanceSessionAction(SESSION_ID);
    expect(closeRes.ok).toBe(true);
    expect(mockDispatchAlerts).toHaveBeenCalledWith({
      studentIdsFilter: [STUDENT.id],
      sendEmails: true,
    });
  });
});
