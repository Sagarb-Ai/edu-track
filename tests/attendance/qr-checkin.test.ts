import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuthenticatedProfile = vi.fn();
const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedProfile: () => mockGetAuthenticatedProfile(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: mockRpc,
    from: mockFrom,
  }),
}));

import { POST as studentCheckInPost } from "@/app/api/student/attendance/check-in/route";
import { POST as teacherGenerateQrPost } from "@/app/api/teacher/attendance/[sessionId]/qr/route";
import { encodeQrPayload, generateQrSecretToken, hashQrToken } from "@/lib/attendance/qr-token";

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

const ON_CAMPUS_LOCATION = {
  latitude: 12.859314,
  longitude: 77.542758,
  accuracy: 24,
};

describe("Phase 5 & 9 QR Attendance Workflow, Geofencing & Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows valid on-campus student QR check-in and passes token hash + coordinates to atomic RPC", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);
    const rawToken = generateQrSecretToken();
    const payload = encodeQrPayload(rawToken);
    const expectedHash = hashQrToken(rawToken);

    mockRpc.mockResolvedValue({
      data: [
        {
          record_id: "rec-1",
          session_id: "sess-1",
          class_name: "CS-A",
          subject_name: "Operating Systems",
          session_date: "2026-10-05",
          checked_in_at: "2026-10-05T09:00:00.000Z",
          status: "present",
        },
      ],
      error: null,
    });

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({ payload, location: ON_CAMPUS_LOCATION }),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.confirmation.status).toBe("present");
    expect(mockRpc).toHaveBeenCalledWith("submit_qr_attendance", {
      p_token_hash: expectedHash,
      p_latitude: ON_CAMPUS_LOCATION.latitude,
      p_longitude: ON_CAMPUS_LOCATION.longitude,
      p_accuracy_meters: ON_CAMPUS_LOCATION.accuracy,
    });

    // Ensure raw token and full coordinates were never logged
    const allLogs = [...logSpy.mock.calls, ...errSpy.mock.calls]
      .flat()
      .join(" ");
    expect(allLogs).not.toContain(rawToken);
    expect(allLogs).not.toContain(String(ON_CAMPUS_LOCATION.latitude));
    expect(allLogs).not.toContain(String(ON_CAMPUS_LOCATION.longitude));
    logSpy.mockRestore();
    errSpy.mockRestore();
  });

  it("rejects off-campus check-in with 403 and formatted distance from RPC details", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "OUTSIDE_CAMPUS", details: "850" },
    });

    const res = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: { latitude: 12.867, longitude: 77.543, accuracy: 20 },
        }),
      }),
    );

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toContain("850 m");
    expect(json.error).toContain("campus");

    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "OUTSIDE_CAMPUS", details: "2400" },
    });

    const farRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: { latitude: 12.88, longitude: 77.55, accuracy: 20 },
        }),
      }),
    );

    expect(farRes.status).toBe(403);
    const farJson = await farRes.json();
    expect(farJson.error).toContain("2.4 km");
  });

  it("rejects poor GPS accuracy with 422", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "LOCATION_INACCURATE" },
    });

    const res = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: { ...ON_CAMPUS_LOCATION, accuracy: 400 },
        }),
      }),
    );

    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.error).toContain("GPS accuracy is too low");
  });

  it("rejects missing location (400) and unconfigured geofence (503)", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);

    const missingLocRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
        }),
      }),
    );
    expect(missingLocRes.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();

    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "LOCATION_INVALID" },
    });
    const invalidRpcRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(invalidRpcRes.status).toBe(400);

    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "GEOFENCE_NOT_CONFIGURED" },
    });
    const unconfiguredRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(unconfiguredRes.status).toBe(503);
  });

  it("rejects expired QR tokens (410)", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "TOKEN_EXPIRED" },
    });

    const payload = encodeQrPayload(generateQrSecretToken());
    const res = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({ payload, location: ON_CAMPUS_LOCATION }),
      }),
    );

    expect(res.status).toBe(410);
  });

  it("rejects invalid or malformed QR tokens (400)", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);

    const malformedRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: "not-a-valid-edutrack-qr-code",
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(malformedRes.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();

    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "INVALID_TOKEN" },
    });
    const unknownRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(unknownRes.status).toBe(400);
  });

  it("rejects duplicate check-ins by the same student (409)", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "DUPLICATE_CHECKIN" },
    });

    const res = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(res.status).toBe(409);
  });

  it("rejects check-ins for closed sessions (410)", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "SESSION_CLOSED" },
    });

    const res = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(res.status).toBe(410);
  });

  it("rejects unauthorized attempts: unauthenticated (401), teacher role (403), proxy/verdict fields (400), and unenrolled student (403)", async () => {
    // 1. Unauthenticated
    mockGetAuthenticatedProfile.mockResolvedValue(null);
    const unauthRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(unauthRes.status).toBe(401);

    // 2. Teacher cannot call student check-in
    mockGetAuthenticatedProfile.mockResolvedValue(TEACHER);
    const teacherRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(teacherRes.status).toBe(403);

    // 3. Student attempting to pass studentId or pre-computed verdict in strict JSON body is rejected
    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);
    const proxyRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
          studentId: "99999999-9999-4999-8999-999999999999",
        }),
      }),
    );
    expect(proxyRes.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();

    const spoofRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
          isInside: true,
        }),
      }),
    );
    expect(spoofRes.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();

    // 4. Unenrolled student rejected
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: "NOT_ENROLLED" },
    });
    const unenrolledRes = await studentCheckInPost(
      new Request("http://localhost/api/student/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({
          payload: encodeQrPayload(generateQrSecretToken()),
          location: ON_CAMPUS_LOCATION,
        }),
      }),
    );
    expect(unenrolledRes.status).toBe(403);
  });

  it("generates QR with 90s TTL for open session and blocks students from generating QR", async () => {
    const sessionId = "77777777-7777-4777-8777-777777777777";

    mockGetAuthenticatedProfile.mockResolvedValue(STUDENT);
    const forbiddenRes = await teacherGenerateQrPost(
      new Request(`http://localhost/api/teacher/attendance/${sessionId}/qr`, {
        method: "POST",
      }),
      { params: Promise.resolve({ sessionId }) },
    );
    expect(forbiddenRes.status).toBe(403);

    mockGetAuthenticatedProfile.mockResolvedValue(TEACHER);
    mockFrom.mockImplementation((table: string) => {
      if (table === "attendance_sessions") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: sessionId, status: "open" },
                error: null,
              }),
            })),
          })),
        };
      }
      if (table === "attendance_qr_tokens") {
        return {
          update: vi.fn(() => ({
            eq: vi.fn(() => ({
              is: vi.fn().mockResolvedValue({ error: null }),
            })),
          })),
          insert: vi.fn().mockResolvedValue({ error: null }),
        };
      }
      return {};
    });

    const okRes = await teacherGenerateQrPost(
      new Request(`http://localhost/api/teacher/attendance/${sessionId}/qr`, {
        method: "POST",
      }),
      { params: Promise.resolve({ sessionId }) },
    );
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json.ttlSeconds).toBe(90);
    expect(json.qrDataUrl).toMatch(/^data:image\/png;base64,/);
  });
});
