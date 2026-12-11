import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

/**
 * Trusted bootstrap for the first (or an additional) teacher account.
 *
 * Run by an operator with the service-role key when there is no approved
 * teacher yet, or to provision faculty without the invite flow.
 *
 * Usage:
 *   npm run provision:teacher -- \
 *     --email=hod@college.edu --name="Dr. Jane Doe" \
 *     --department="Computer Science" --employee-id=EMP-1001 \
 *     [--password="StrongPass!234"]
 *
 * If --password is omitted, a random temporary password is generated and
 * printed once. Rotate it after first sign-in.
 */

function loadLocalEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (const raw of argv) {
    if (!raw.startsWith("--")) continue;
    const body = raw.slice(2);
    const eq = body.indexOf("=");
    if (eq === -1) continue;
    args[body.slice(0, eq)] = body.slice(eq + 1);
  }
  return args;
}

function generatePassword(): string {
  return `${randomBytes(9).toString("base64url")}aA1!`;
}

async function main() {
  loadLocalEnv();

  const args = parseArgs(process.argv.slice(2));
  const email = (args.email ?? "").trim().toLowerCase();
  const fullName = (args.name ?? "").trim();
  const department = (args.department ?? "").trim() || null;
  const employeeId = (args["employee-id"] ?? "").trim().toUpperCase() || null;
  const password = args.password ?? generatePassword();
  const generated = !args.password;

  if (!email || !fullName) {
    throw new Error(
      "Usage: npm run provision:teacher -- --email=<email> --name=<full name> [--department=<dept>] [--employee-id=<id>] [--password=<password>]",
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (
    !url ||
    !serviceKey ||
    url.includes("your-project-ref.supabase.co") ||
    serviceKey === "your-supabase-service-role-key"
  ) {
    throw new Error(
      "Missing or placeholder NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local",
    );
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: list, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;

  const existing = list.users.find(
    (user) => user.email?.toLowerCase() === email,
  );

  let userId: string;
  if (existing) {
    userId = existing.id;
    console.log(`Using existing auth user: ${email}`);
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error) throw error;
    userId = data.user.id;
    console.log(`Created auth user: ${email}`);
  }

  const { error: profileError } = await supabase.from("profiles").upsert(
    {
      id: userId,
      email,
      full_name: fullName,
      role: "teacher",
      department,
      employee_id: employeeId,
    },
    { onConflict: "id" },
  );

  if (profileError) throw profileError;

  console.log("Teacher profile provisioned successfully.");
  if (!existing) {
    console.log(`Email: ${email}`);
    if (generated) {
      console.log(`Temporary password: ${password}`);
      console.log("Share this securely and rotate it after first sign-in.");
    }
  }
}

main().catch((err) => {
  console.error(
    "Provisioning failed:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
