import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ATTENDANCE_WARNING_THRESHOLD,
  aggregateStudentAttendance,
  type RawRecordForCalculation,
  type RawSessionForCalculation,
} from "@/lib/attendance/calculations";
import {
  buildStudentReminderEmail,
  buildTeacherDigestEmail,
} from "@/lib/email/templates";
import {
  sendEmailWithResend,
  type EmailSender,
} from "@/lib/email/resend";
import { getAppBaseUrl } from "@/lib/app-url";

export interface ReminderRunSummary {
  evaluatedStudents: number;
  belowThresholdStudents: number;
  inAppCreated: number;
  emailsSent: number;
  emailsFailed: number;
  skippedDuplicate: number;
}

export function getCooldownHours(): number {
  const parsed = Number(process.env.REMINDER_COOLDOWN_HOURS ?? "72");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 72;
}

export function computeCooldownBucket(
  nowMs: number = Date.now(),
  cooldownHours: number = getCooldownHours(),
): string {
  const bucketSizeMs = cooldownHours * 60 * 60 * 1000;
  return String(Math.floor(nowMs / bucketSizeMs));
}

export async function dispatchLowAttendanceAlerts(options?: {
  studentIdsFilter?: string[];
  nowMs?: number;
  cooldownHours?: number;
  emailSender?: EmailSender;
  sendEmails?: boolean;
}): Promise<ReminderRunSummary> {
  const admin = createSupabaseAdminClient();
  const nowMs = options?.nowMs ?? Date.now();
  const cooldownHours = options?.cooldownHours ?? getCooldownHours();
  const cooldownBucket = computeCooldownBucket(nowMs, cooldownHours);
  const emailSender = options?.emailSender ?? sendEmailWithResend;
  const shouldSendEmails = options?.sendEmails ?? true;
  const appUrl = getAppBaseUrl();

  const summary: ReminderRunSummary = {
    evaluatedStudents: 0,
    belowThresholdStudents: 0,
    inAppCreated: 0,
    emailsSent: 0,
    emailsFailed: 0,
    skippedDuplicate: 0,
  };

  let studentQuery = admin
    .from("profiles")
    .select("id, email, full_name, student_id_number")
    .eq("role", "student");

  if (options?.studentIdsFilter && options.studentIdsFilter.length > 0) {
    studentQuery = studentQuery.in("id", options.studentIdsFilter);
  }

  const [{ data: students, error: stuErr }, { data: sessionsRaw, error: sessErr }] =
    await Promise.all([
      studentQuery,
      admin
        .from("attendance_sessions")
        .select(
          "id, class_id, subject_id, session_date, topic, status, classes(name), subjects(code, name)",
        )
        .eq("status", "completed"),
    ]);

  if (stuErr) throw stuErr;
  if (sessErr) throw sessErr;
  if (!students || students.length === 0 || !sessionsRaw || sessionsRaw.length === 0) {
    return summary;
  }

  const sessionIds = sessionsRaw.map((s) => s.id);
  const studentIds = students.map((s) => s.id);

  const [
    { data: recordsRaw, error: recErr },
    { data: subjectTeachersRaw, error: stErr },
    { data: existingLogs, error: logErr },
  ] = await Promise.all([
    admin
      .from("attendance_records")
      .select("id, session_id, student_id, status, source, checked_in_at")
      .in("session_id", sessionIds)
      .in("student_id", studentIds),
    admin
      .from("subject_teachers")
      .select("subject_id, teacher_id, profiles!subject_teachers_teacher_id_fkey(id, email, full_name)"),
    admin
      .from("notification_delivery_logs")
      .select("recipient_id, channel, alert_scope, status")
      .eq("cooldown_bucket", cooldownBucket)
      .eq("status", "sent"),
  ]);

  if (recErr) throw recErr;
  if (stErr) throw stErr;
  if (logErr) throw logErr;

  const sentSet = new Set<string>(
    (existingLogs ?? []).map(
      (l) => `${l.recipient_id}:${l.channel}:${l.alert_scope}`,
    ),
  );

  const sessions: RawSessionForCalculation[] = sessionsRaw.map((row) => {
    const cls = row.classes as unknown as { name?: string } | null;
    const subj = row.subjects as unknown as { code?: string; name?: string } | null;
    return {
      id: row.id,
      classId: row.class_id,
      className: cls?.name ?? "Class",
      subjectId: row.subject_id,
      subjectCode: subj?.code ?? "SUBJ",
      subjectName: subj?.name ?? "Subject",
      sessionDate: row.session_date,
      topic: row.topic,
      status: row.status,
    };
  });

  const records: RawRecordForCalculation[] = (recordsRaw ?? []).map((r) => ({
    id: r.id,
    sessionId: r.session_id,
    studentId: r.student_id,
    status: r.status,
    source: r.source,
    checkedInAt: r.checked_in_at,
  }));

  const teachersBySubject = new Map<
    string,
    Array<{ id: string; email: string; fullName: string }>
  >();

  for (const row of subjectTeachersRaw ?? []) {
    const teacherProfile = row.profiles as unknown as {
      id: string;
      email: string;
      full_name: string;
    } | null;
    if (!teacherProfile) continue;
    const list = teachersBySubject.get(row.subject_id) ?? [];
    list.push({
      id: teacherProfile.id,
      email: teacherProfile.email,
      fullName: teacherProfile.full_name,
    });
    teachersBySubject.set(row.subject_id, list);
  }

  const teacherDigestAccumulator = new Map<
    string,
    {
      teacher: { id: string; email: string; fullName: string };
      subjectId: string;
      subjectCode: string;
      subjectName: string;
      atRiskStudents: Array<{
        studentId: string;
        studentName: string;
        studentIdNumber: string | null;
        percentage: number;
      }>;
    }
  >();

  for (const student of students) {
    summary.evaluatedStudents += 1;
    const overview = aggregateStudentAttendance({
      studentId: student.id,
      sessions,
      records,
    });

    const lowSubjects = overview.subjectBreakdown.filter(
      (s) => s.isBelowThreshold,
    );

    if (!overview.isBelowThreshold && lowSubjects.length === 0) {
      continue;
    }

    summary.belowThresholdStudents += 1;

    // 1. In-app notification for student (deduplicated by recipient_id + dedupe_key)
    const studentDedupeKey = `low_student:${student.id}:overall:${cooldownBucket}`;
    const { data: insertedNotif, error: notifErr } = await admin
      .from("notifications")
      .upsert(
        {
          recipient_id: student.id,
          type: "low_attendance_student",
          title: `Attendance Below ${ATTENDANCE_WARNING_THRESHOLD}%`,
          message: `Your overall attendance is ${overview.overallPercentage.toFixed(1)}% (${overview.presentCount}/${overview.totalCompletedSessions} completed sessions).`,
          related_student_id: student.id,
          related_subject_id: lowSubjects[0]?.subjectId ?? null,
          dedupe_key: studentDedupeKey,
        },
        { onConflict: "recipient_id,dedupe_key", ignoreDuplicates: true },
      )
      .select("id");

    if (notifErr) throw notifErr;
    if (insertedNotif && insertedNotif.length > 0) {
      summary.inAppCreated += 1;
    } else {
      summary.skippedDuplicate += 1;
    }

    // 2. Email reminder for student with cooldown check
    if (shouldSendEmails) {
      const emailScope = "student_overall";
      const sentKey = `${student.id}:email:${emailScope}`;
      if (sentSet.has(sentKey)) {
        summary.skippedDuplicate += 1;
      } else {
        const emailPayload = buildStudentReminderEmail({
          studentName: student.full_name,
          overallPercentage: overview.overallPercentage,
          presentCount: overview.presentCount,
          totalCompletedSessions: overview.totalCompletedSessions,
          lowSubjects: lowSubjects.map((s) => ({
            subjectCode: s.subjectCode,
            subjectName: s.subjectName,
            percentage: s.attendancePercentage,
          })),
          portalUrl: `${appUrl}/student/attendance`,
        });

        const sendRes = await emailSender({
          to: student.email,
          ...emailPayload,
        });

        await admin.from("notification_delivery_logs").insert({
          recipient_id: student.id,
          channel: "email",
          alert_scope: emailScope,
          cooldown_bucket: cooldownBucket,
          status: sendRes.ok ? "sent" : "failed",
          provider_message_id: sendRes.messageId ?? null,
          error_message: sendRes.error ?? null,
        });

        if (sendRes.ok) {
          summary.emailsSent += 1;
          sentSet.add(sentKey);
        } else {
          summary.emailsFailed += 1;
        }
      }
    }

    // 3. Collect responsible teachers for low-attendance subjects
    for (const subj of lowSubjects) {
      const assignedTeachers = teachersBySubject.get(subj.subjectId) ?? [];
      for (const teacher of assignedTeachers) {
        const accKey = `${teacher.id}:${subj.subjectId}`;
        const existing = teacherDigestAccumulator.get(accKey) ?? {
          teacher,
          subjectId: subj.subjectId,
          subjectCode: subj.subjectCode,
          subjectName: subj.subjectName,
          atRiskStudents: [],
        };
        existing.atRiskStudents.push({
          studentId: student.id,
          studentName: student.full_name,
          studentIdNumber: student.student_id_number,
          percentage: subj.attendancePercentage,
        });
        teacherDigestAccumulator.set(accKey, existing);
      }
    }
  }

  // 4. Send teacher notifications & digest emails
  for (const digest of teacherDigestAccumulator.values()) {
    for (const stu of digest.atRiskStudents) {
      const teacherNotifDedupe = `low_teacher:${digest.teacher.id}:${stu.studentId}:${digest.subjectId}:${cooldownBucket}`;
      const { data: insertedTeacherNotif, error: tNotifErr } = await admin
        .from("notifications")
        .upsert(
          {
            recipient_id: digest.teacher.id,
            type: "low_attendance_teacher",
            title: `Low Attendance Alert: ${digest.subjectCode}`,
            message: `${stu.studentName} is at ${stu.percentage.toFixed(1)}% in ${digest.subjectCode} (${digest.subjectName}).`,
            related_student_id: stu.studentId,
            related_subject_id: digest.subjectId,
            dedupe_key: teacherNotifDedupe,
          },
          { onConflict: "recipient_id,dedupe_key", ignoreDuplicates: true },
        )
        .select("id");

      if (tNotifErr) throw tNotifErr;
      if (insertedTeacherNotif && insertedTeacherNotif.length > 0) {
        summary.inAppCreated += 1;
      } else {
        summary.skippedDuplicate += 1;
      }
    }

    if (shouldSendEmails) {
      const emailScope = `teacher_subject:${digest.subjectId}`;
      const sentKey = `${digest.teacher.id}:email:${emailScope}`;
      if (sentSet.has(sentKey)) {
        summary.skippedDuplicate += 1;
      } else {
        const emailPayload = buildTeacherDigestEmail({
          teacherName: digest.teacher.fullName,
          subjectCode: digest.subjectCode,
          subjectName: digest.subjectName,
          atRiskStudents: digest.atRiskStudents.map((s) => ({
            studentName: s.studentName,
            studentIdNumber: s.studentIdNumber,
            percentage: s.percentage,
          })),
          portalUrl: `${appUrl}/teacher/reports`,
        });

        const sendRes = await emailSender({
          to: digest.teacher.email,
          ...emailPayload,
        });

        await admin.from("notification_delivery_logs").insert({
          recipient_id: digest.teacher.id,
          channel: "email",
          alert_scope: emailScope,
          cooldown_bucket: cooldownBucket,
          status: sendRes.ok ? "sent" : "failed",
          provider_message_id: sendRes.messageId ?? null,
          error_message: sendRes.error ?? null,
        });

        if (sendRes.ok) {
          summary.emailsSent += 1;
          sentSet.add(sentKey);
        } else {
          summary.emailsFailed += 1;
        }
      }
    }
  }

  return summary;
}
