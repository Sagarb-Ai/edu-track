import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase/migrations");

const EXPECTED_MIGRATIONS = [
  "202612010001_create_profiles_and_rls.sql",
  "202612010002_academic_management.sql",
  "202612010003_manual_attendance.sql",
  "202612010004_qr_attendance.sql",
  "202612010005_notifications_and_reminders.sql",
  "202612070001_registration_and_approval.sql",
  "202612070002_migration_corrections.sql",
  "202612100001_campus_geofence.sql",
] as const;

const ALL_TABLES = [
  "profiles",
  "classes",
  "subjects",
  "class_enrollments",
  "subject_teachers",
  "attendance_sessions",
  "attendance_records",
  "attendance_qr_tokens",
  "notifications",
  "notification_delivery_logs",
  "teacher_invites",
  "registration_requests",
  "account_approvals",
  "campus_geofences",
] as const;

function stripSqlCommentsAndStrings(sql: string): string {
  return sql
    .replace(/--[^\r\n]*/g, "")
    .replace(/\$\$[\s\S]*?\$\$/g, "''")
    .replace(/'(?:''|[^'])*'/g, "''");
}

describe("Supabase Migrations, Schema Order, FKs & RLS", () => {
  it("preserves the 7 previous migrations and orders all 8 migrations chronologically", () => {
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    expect(files).toEqual([...EXPECTED_MIGRATIONS]);

    for (let i = 1; i < files.length; i += 1) {
      const prevTs = files[i - 1].split("_")[0];
      const currTs = files[i].split("_")[0];
      expect(currTs > prevTs).toBe(true);
    }
  });

  it("has balanced SQL dollar-quoting, parentheses, and statement terminators in every migration", () => {
    for (const file of EXPECTED_MIGRATIONS) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      const dollarDelimiters = sql.match(/\$\$/g) ?? [];
      expect(
        dollarDelimiters.length % 2,
        `${file} has unbalanced $$ delimiters`,
      ).toBe(0);

      const stripped = stripSqlCommentsAndStrings(sql);
      let depth = 0;
      for (const ch of stripped) {
        if (ch === "(") depth += 1;
        if (ch === ")") depth -= 1;
        expect(depth, `${file} has unmatched ')'`).toBeGreaterThanOrEqual(0);
      }
      expect(depth, `${file} has unclosed '('`).toBe(0);
      expect(stripped.trim().endsWith(";")).toBe(true);
    }
  });

  it("defines tables and foreign keys only after referenced tables exist", () => {
    const definedTables = new Set<string>(["auth.users"]);

    for (const file of EXPECTED_MIGRATIONS) {
      const sql = stripSqlCommentsAndStrings(
        fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"),
      );

      for (const match of sql.matchAll(
        /create\s+table\s+if\s+not\s+exists\s+public\.([a-z_]+)/gi,
      )) {
        definedTables.add(`public.${match[1].toLowerCase()}`);
      }

      for (const match of sql.matchAll(
        /references\s+(auth\.users|public\.[a-z_]+)\s*\(/gi,
      )) {
        const target = match[1].toLowerCase();
        expect(
          definedTables.has(target),
          `${file} references ${target} before it is created`,
        ).toBe(true);
      }
    }

    for (const table of ALL_TABLES) {
      expect(definedTables.has(`public.${table}`)).toBe(true);
    }
  });

  it("enables and forces RLS on all 14 public tables", () => {
    const combinedSql = EXPECTED_MIGRATIONS.map((file) =>
      fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").toLowerCase(),
    ).join("\n");

    for (const table of ALL_TABLES) {
      expect(combinedSql).toContain(
        `alter table public.${table} enable row level security`,
      );
      expect(combinedSql).toContain(
        `alter table public.${table} force row level security`,
      );
    }
  });

  it("enforces student read-only attendance and teacher manual/QR attendance policies", () => {
    const manualSql = fs
      .readFileSync(
        path.join(MIGRATIONS_DIR, "202612010003_manual_attendance.sql"),
        "utf8",
      )
      .toLowerCase();
    const qrSql = fs
      .readFileSync(
        path.join(MIGRATIONS_DIR, "202612010004_qr_attendance.sql"),
        "utf8",
      )
      .toLowerCase();

    // Teachers have full control on attendance_sessions & attendance_records
    expect(manualSql).toContain('create policy "attendance_sessions_teacher_all"');
    expect(manualSql).toContain('create policy "attendance_records_teacher_all"');

    // Students can only SELECT their own attendance_records
    expect(manualSql).toContain('create policy "attendance_records_student_select_own"');
    expect(manualSql).not.toMatch(/create policy "attendance_records_student_(insert|update|delete)/);

    // Teachers manage QR tokens; students have no direct policies on attendance_qr_tokens
    expect(qrSql).toContain('create policy "attendance_qr_tokens_teacher_select"');
    expect(qrSql).toContain('create policy "attendance_qr_tokens_teacher_insert"');
    expect(qrSql).toContain('create policy "attendance_qr_tokens_teacher_update"');
    expect(qrSql).not.toMatch(/create policy "attendance_qr_tokens_student/);

    // Atomic QR check-in RPC verifies student role, enrollment, expiry, and revocation
    expect(qrSql).toContain("create or replace function public.submit_qr_attendance");
    expect(qrSql).toContain("if v_role is distinct from 'student'");
    expect(qrSql).toContain("grant execute on function public.submit_qr_attendance(text) to authenticated");
  });

  it("applies migration corrections for notifications upsert, SECURITY DEFINER guards, and search_path", () => {
    const correctionsSql = fs
      .readFileSync(
        path.join(MIGRATIONS_DIR, "202612070002_migration_corrections.sql"),
        "utf8",
      )
      .toLowerCase();

    // 1. Full unique index on (recipient_id, dedupe_key) without partial WHERE clause
    expect(correctionsSql).toContain("drop index if exists public.notifications_unique_dedupe");
    expect(correctionsSql).toMatch(
      /create unique index if not exists notifications_unique_dedupe\s+on public\.notifications \(recipient_id, dedupe_key\);/,
    );

    // 2. Both SECURITY DEFINER trigger functions avoid current_user = 'postgres' bypass
    expect(correctionsSql).toContain(
      "create or replace function public.prevent_protected_profile_changes()",
    );
    expect(correctionsSql).toContain(
      "create or replace function public.protect_notification_immutable_fields()",
    );
    expect(correctionsSql).not.toContain("or current_user = 'postgres'");
    expect(correctionsSql).toContain("auth.uid() is null and session_user in ('postgres', 'supabase_admin')");

    // 3. Explicit search_path on set_updated_at()
    expect(correctionsSql).toMatch(
      /create or replace function public\.set_updated_at\(\)[\s\S]*?set search_path = public/,
    );
  });

  it("enforces registration and approval table RLS isolation", () => {
    const regSql = fs
      .readFileSync(
        path.join(MIGRATIONS_DIR, "202612070001_registration_and_approval.sql"),
        "utf8",
      )
      .toLowerCase();

    expect(regSql).toContain('create policy "registration_requests_select_own"');
    expect(regSql).toContain("using (user_id = auth.uid())");
    expect(regSql).not.toMatch(/on public\.teacher_invites\s+for/);
    expect(regSql).not.toMatch(/on public\.account_approvals\s+for/);
  });

  it("enforces server-side campus geofencing inside submit_qr_attendance and locks down campus_geofences", () => {
    const geoSql = fs
      .readFileSync(
        path.join(MIGRATIONS_DIR, "202612100001_campus_geofence.sql"),
        "utf8",
      )
      .toLowerCase();

    expect(geoSql).toContain("create table if not exists public.campus_geofences");
    expect(geoSql).toContain("alter table public.campus_geofences enable row level security");
    expect(geoSql).toContain("alter table public.campus_geofences force row level security");
    expect(geoSql).not.toMatch(/create policy .* on public\.campus_geofences/);

    expect(geoSql).toContain("add column if not exists check_in_latitude double precision");
    expect(geoSql).toContain("add column if not exists check_in_longitude double precision");
    expect(geoSql).toContain("add column if not exists check_in_accuracy_meters double precision");
    expect(geoSql).toContain("add column if not exists check_in_distance_meters double precision");

    expect(geoSql).toContain("drop function if exists public.submit_qr_attendance(text)");
    expect(geoSql).toContain("create or replace function public.submit_qr_attendance");
    expect(geoSql).toContain("location_required");
    expect(geoSql).toContain("location_invalid");
    expect(geoSql).toContain("geofence_not_configured");
    expect(geoSql).toContain("location_inaccurate");
    expect(geoSql).toContain("outside_campus");
    expect(geoSql).toContain(
      "grant execute on function public.submit_qr_attendance(text, double precision, double precision, double precision) to authenticated",
    );
    expect(geoSql).toContain("notify pgrst, 'reload schema'");
  });
});
