import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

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

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run development seed script in production.");
  }

  loadLocalEnv();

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

  const seedUsers = [
    {
      email: "teacher@edutrack.local",
      password: "TeacherPassword123!",
      full_name: "Dr. Elena Vance",
      role: "teacher" as const,
      department: "Computer Science",
      student_id_number: null,
    },
    {
      email: "student1@edutrack.local",
      password: "StudentPassword123!",
      full_name: "Alex Rivera",
      role: "student" as const,
      department: "Computer Science",
      student_id_number: "CS23041",
    },
    {
      email: "student2@edutrack.local",
      password: "StudentPassword123!",
      full_name: "Maya Patel",
      role: "student" as const,
      department: "Computer Science",
      student_id_number: "CS23042",
    },
  ];

  const { data: existingList, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;

  const userIdsByEmail = new Map<string, string>();
  for (const u of existingList.users) {
    if (u.email) userIdsByEmail.set(u.email.toLowerCase(), u.id);
  }

  for (const account of seedUsers) {
    let userId = userIdsByEmail.get(account.email.toLowerCase());
    if (!userId) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: account.email,
        password: account.password,
        email_confirm: true,
        user_metadata: {
          full_name: account.full_name,
          role: account.role,
        },
      });
      if (error) throw error;
      userId = data.user.id;
      console.log(`Created auth user: ${account.email}`);
    } else {
      console.log(`Existing auth user: ${account.email}`);
    }

    const { error: profileErr } = await supabase.from("profiles").upsert(
      {
        id: userId,
        email: account.email,
        full_name: account.full_name,
        role: account.role,
        department: account.department,
        student_id_number: account.student_id_number,
      },
      { onConflict: "id" },
    );
    if (profileErr) throw profileErr;
    userIdsByEmail.set(account.email.toLowerCase(), userId);
  }

  const teacherId = userIdsByEmail.get("teacher@edutrack.local")!;
  const student1Id = userIdsByEmail.get("student1@edutrack.local")!;
  const student2Id = userIdsByEmail.get("student2@edutrack.local")!;

  const { data: cls, error: clsErr } = await supabase
    .from("classes")
    .upsert(
      {
        code: "CS-2026-A",
        name: "B.Sc. Computer Science - Section A",
        academic_year: "2026-2027",
        semester: "Semester 5",
        description: "Core undergraduate computer science cohort",
        created_by: teacherId,
      },
      { onConflict: "code" },
    )
    .select("id")
    .single();
  if (clsErr) throw clsErr;

  const subjectsToSeed = [
    {
      code: "CS-304",
      name: "Operating Systems",
      class_id: cls.id,
      credits: 4,
      description: "Processes, concurrency, memory management, and file systems",
      created_by: teacherId,
    },
    {
      code: "CS-312",
      name: "Database Systems",
      class_id: cls.id,
      credits: 4,
      description: "Relational modeling, SQL, transactions, and indexing",
      created_by: teacherId,
    },
  ];

  const { data: seededSubjects, error: subjErr } = await supabase
    .from("subjects")
    .upsert(subjectsToSeed, { onConflict: "code" })
    .select("id, code");
  if (subjErr) throw subjErr;

  const { error: enrollErr } = await supabase.from("class_enrollments").upsert(
    [
      { class_id: cls.id, student_id: student1Id, assigned_by: teacherId },
      { class_id: cls.id, student_id: student2Id, assigned_by: teacherId },
    ],
    { onConflict: "class_id,student_id" },
  );
  if (enrollErr) throw enrollErr;

  if (seededSubjects && seededSubjects.length > 0) {
    const { error: assignErr } = await supabase.from("subject_teachers").upsert(
      seededSubjects.map((s) => ({
        subject_id: s.id,
        teacher_id: teacherId,
        assigned_by: teacherId,
      })),
      { onConflict: "subject_id,teacher_id" },
    );
    if (assignErr) throw assignErr;
  }

  console.log("Development seed completed successfully.");
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
