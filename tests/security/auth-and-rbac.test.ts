import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetAuthenticatedProfile = vi.fn();
const mockGetUser = vi.fn();
const mockProfileMaybeSingle = vi.fn();

vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/session")>();
  return {
    ...actual,
    getAuthenticatedProfile: () => mockGetAuthenticatedProfile(),
  };
});

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: mockProfileMaybeSingle,
        })),
      })),
    })),
  })),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { proxy } from "@/proxy";
import { GET as getStudentsApi, POST as postStudentsApi } from "@/app/api/teacher/students/route";
import { requireStudentGuard, requireTeacherGuard } from "@/lib/auth/guards";
import { isSupabaseConfigured } from "@/lib/supabase/env";

describe("Phase 2 Security & RBAC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-example";
  });

  it("redirects unauthenticated access on /teacher and /student to /login", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });

    const teacherReq = new NextRequest("http://localhost:3000/teacher");
    const teacherRes = await proxy(teacherReq);
    expect(teacherRes.status).toBe(307);
    expect(teacherRes.headers.get("location")).toContain("/login");

    const studentReq = new NextRequest("http://localhost:3000/student");
    const studentRes = await proxy(studentReq);
    expect(studentRes.status).toBe(307);
    expect(studentRes.headers.get("location")).toContain("/login");
  });

  it("rejects unauthenticated access to teacher API routes with 401", async () => {
    mockGetAuthenticatedProfile.mockResolvedValue(null);

    const res = await getStudentsApi();
    expect(res.status).toBe(401);
  });

  it("allows teacher login redirect from /login -> /teacher and passes teacher guard", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "teacher-1" } } });
    mockProfileMaybeSingle.mockResolvedValue({ data: { role: "teacher" } });

    const req = new NextRequest("http://localhost:3000/login");
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/teacher");

    mockGetAuthenticatedProfile.mockResolvedValue({
      id: "teacher-1",
      email: "teacher@edutrack.local",
      fullName: "Dr. Vance",
      role: "teacher",
      studentIdNumber: null,
      department: "CS",
      createdAt: "2026-01-01",
    });

    await expect(requireTeacherGuard()).resolves.toMatchObject({ role: "teacher" });
  });

  it("allows student login redirect from /login -> /student and passes student guard", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "student-1" } } });
    mockProfileMaybeSingle.mockResolvedValue({ data: { role: "student" } });

    const req = new NextRequest("http://localhost:3000/login");
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/student");

    mockGetAuthenticatedProfile.mockResolvedValue({
      id: "student-1",
      email: "student1@edutrack.local",
      fullName: "Alex Rivera",
      role: "student",
      studentIdNumber: "CS23041",
      department: "CS",
      createdAt: "2026-01-01",
    });

    await expect(requireStudentGuard()).resolves.toMatchObject({ role: "student" });
  });

  it("blocks student from opening /teacher routes and teacher APIs", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "student-1" } } });
    mockProfileMaybeSingle.mockResolvedValue({ data: { role: "student" } });

    const req = new NextRequest("http://localhost:3000/teacher/students");
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/student");

    mockGetAuthenticatedProfile.mockResolvedValue({
      id: "student-1",
      email: "student1@edutrack.local",
      fullName: "Alex Rivera",
      role: "student",
      studentIdNumber: "CS23041",
      department: "CS",
      createdAt: "2026-01-01",
    });

    const apiRes = await postStudentsApi(
      new Request("http://localhost/api/teacher/students", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    );
    expect(apiRes.status).toBe(403);
  });

  it("enforces RLS and triggers preventing student role/profile edits and cross-student reads in migrations", () => {
    const migrationSql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/202612010001_create_profiles_and_rls.sql",
      ),
      "utf8",
    );

    // No admin role allowed
    expect(migrationSql).toContain("check (role in ('teacher', 'student'))");
    expect(migrationSql).not.toContain("'admin'");

    // Trigger prevents students modifying protected profile data / role
    expect(migrationSql).toContain("prevent_protected_profile_changes");
    expect(migrationSql).toContain("students cannot modify profile records");

    // RLS enforces own-profile select only for students (blocks reading another student's profile)
    expect(migrationSql).toContain("force row level security");
    expect(migrationSql).toContain("using (auth.uid() = id)");
    expect(migrationSql).toContain("public.current_user_role() = 'teacher'");
  });

  it("never exposes service role or secret keys in client-side source files", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const violations: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
          const text = fs.readFileSync(full, "utf8");
          if (
            text.includes("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE") ||
            text.includes("NEXT_PUBLIC_RESEND") ||
            text.includes("NEXT_PUBLIC_CRON_SECRET")
          ) {
            violations.push(full);
          }
          if (
            (text.startsWith('"use client"') || text.startsWith("'use client'")) &&
            (text.includes("SUPABASE_SERVICE_ROLE_KEY") ||
              text.includes("RESEND_API_KEY") ||
              text.includes("CRON_SECRET"))
          ) {
            violations.push(full);
          }
        }
      }
    }

    walk(srcRoot);
    expect(violations).toEqual([]);
  });

  it("treats placeholder .env.example Supabase values as unconfigured", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://your-project-ref.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "your-supabase-anon-key";
    expect(isSupabaseConfigured()).toBe(false);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-example";
    expect(isSupabaseConfigured()).toBe(true);
  });
});
