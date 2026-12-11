import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockAdminFrom = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

import { dispatchLowAttendanceAlerts } from "@/lib/notifications/low-attendance-service";
import { GET as cronGet } from "@/app/api/cron/attendance-reminders/route";
import { buildCsvContent } from "@/lib/reports/export-csv";
import { sendEmailWithResend } from "@/lib/email/resend";

describe("Phase 6 Notifications, Email Delivery, Cron & Reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "super-secret-cron-token-123456";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
  });

  it("enforces CRON_SECRET verification on scheduled endpoint", async () => {
    const missingAuth = await cronGet(
      new NextRequest("http://localhost/api/cron/attendance-reminders"),
    );
    expect(missingAuth.status).toBe(401);

    const wrongAuth = await cronGet(
      new NextRequest("http://localhost/api/cron/attendance-reminders", {
        headers: { authorization: "Bearer wrong-secret" },
      }),
    );
    expect(wrongAuth.status).toBe(401);

    delete process.env.CRON_SECRET;
    const unconfigured = await cronGet(
      new NextRequest("http://localhost/api/cron/attendance-reminders", {
        headers: { authorization: "Bearer anything" },
      }),
    );
    expect(unconfigured.status).toBe(500);
  });

  it("triggers <75% notifications, suppresses duplicates during cooldown, and handles email delivery failures gracefully", async () => {
    const insertedNotifications: Array<Record<string, unknown>> = [];
    const sentLogs: Array<{
      recipient_id: string;
      channel: string;
      alert_scope: string;
      status: string;
    }> = [];

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn().mockResolvedValue({
              data: [
                {
                  id: "stu-low",
                  email: "low@edutrack.local",
                  full_name: "Low Student",
                  student_id_number: "CS01",
                },
                {
                  id: "stu-ok",
                  email: "ok@edutrack.local",
                  full_name: "Good Student",
                  student_id_number: "CS02",
                },
              ],
              error: null,
            }),
          })),
        };
      }

      if (table === "attendance_sessions") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn().mockResolvedValue({
              data: [
                {
                  id: "s1",
                  class_id: "c1",
                  subject_id: "sub1",
                  session_date: "2026-10-01",
                  topic: null,
                  status: "completed",
                  classes: { name: "CS-A" },
                  subjects: { code: "CS-304", name: "OS" },
                },
                {
                  id: "s2",
                  class_id: "c1",
                  subject_id: "sub1",
                  session_date: "2026-10-02",
                  topic: null,
                  status: "completed",
                  classes: { name: "CS-A" },
                  subjects: { code: "CS-304", name: "OS" },
                },
              ],
              error: null,
            }),
          })),
        };
      }

      if (table === "attendance_records") {
        return {
          select: vi.fn(() => ({
            in: vi.fn(() => ({
              in: vi.fn().mockResolvedValue({
                data: [
                  // stu-low: 1/2 = 50% (<75%)
                  { id: "r1", session_id: "s1", student_id: "stu-low", status: "present" },
                  { id: "r2", session_id: "s2", student_id: "stu-low", status: "absent" },
                  // stu-ok: 2/2 = 100% (>=75%)
                  { id: "r3", session_id: "s1", student_id: "stu-ok", status: "present" },
                  { id: "r4", session_id: "s2", student_id: "stu-ok", status: "present" },
                ],
                error: null,
              }),
            })),
          })),
        };
      }

      if (table === "subject_teachers") {
        return {
          select: vi.fn().mockResolvedValue({
            data: [
              {
                subject_id: "sub1",
                teacher_id: "teach-1",
                profiles: {
                  id: "teach-1",
                  email: "teacher@edutrack.local",
                  full_name: "Dr. Vance",
                },
              },
            ],
            error: null,
          }),
        };
      }

      if (table === "notification_delivery_logs") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({
                data: sentLogs.filter((l) => l.status === "sent"),
                error: null,
              }),
            })),
          })),
          insert: vi.fn((payload) => {
            sentLogs.push(payload);
            return Promise.resolve({ error: null });
          }),
        };
      }

      if (table === "notifications") {
        return {
          upsert: vi.fn((payload: Record<string, unknown>) => {
            const exists = insertedNotifications.some(
              (n) =>
                n.recipient_id === payload.recipient_id &&
                n.dedupe_key === payload.dedupe_key,
            );
            if (!exists) {
              insertedNotifications.push(payload);
            }
            return {
              select: vi.fn().mockResolvedValue({
                data: exists ? [] : [{ id: "notif-1" }],
                error: null,
              }),
            };
          }),
        };
      }

      return {};
    });

    // Simulate student email failing while teacher digest succeeds
    const mockEmailSender = vi.fn(async ({ to }: { to: string }) => {
      if (to === "low@edutrack.local") {
        return { ok: false, error: "Simulated Resend 429 rate limit" };
      }
      return { ok: true, messageId: "msg-teacher-1" };
    });

    const firstRun = await dispatchLowAttendanceAlerts({
      nowMs: 1_700_000_000_000,
      cooldownHours: 72,
      emailSender: mockEmailSender,
    });

    expect(firstRun.evaluatedStudents).toBe(2);
    expect(firstRun.belowThresholdStudents).toBe(1);
    // 1 student alert + 1 teacher alert
    expect(firstRun.inAppCreated).toBe(2);
    expect(firstRun.emailsFailed).toBe(1);
    expect(firstRun.emailsSent).toBe(1);

    // Second run inside same 72h cooldown window: teacher email & both in-app alerts skipped;
    // failed student email is allowed to retry once
    const secondRun = await dispatchLowAttendanceAlerts({
      nowMs: 1_700_000_000_000 + 60_000,
      cooldownHours: 72,
      emailSender: mockEmailSender,
    });

    expect(secondRun.inAppCreated).toBe(0);
    expect(secondRun.skippedDuplicate).toBeGreaterThanOrEqual(3);
  });

  it("handles missing RESEND_API_KEY gracefully without throwing", async () => {
    delete process.env.RESEND_API_KEY;
    const res = await sendEmailWithResend({
      to: "student@edutrack.local",
      subject: "Test",
      html: "<p>Hi</p>",
      text: "Hi",
    });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("RESEND_API_KEY");
  });

  it("exports RFC 4180 CSV with formula-injection protection", () => {
    const csv = buildCsvContent(
      ["Student", "Notes", "Rate"],
      [
        ["=CMD('calc')", 'Hello, "World"', "72.50%"],
        ["+SUM(1,2)", "Normal", "80.00%"],
      ],
    );

    expect(csv).toContain("'=CMD('calc')");
    expect(csv).toContain("'+SUM(1,2)");
    expect(csv).toContain('"Hello, ""World"""');
  });
});
