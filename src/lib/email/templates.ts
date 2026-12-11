function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface StudentReminderEmailInput {
  studentName: string;
  overallPercentage: number;
  presentCount: number;
  totalCompletedSessions: number;
  lowSubjects: Array<{
    subjectCode: string;
    subjectName: string;
    percentage: number;
  }>;
  portalUrl: string;
}

export function buildStudentReminderEmail(input: StudentReminderEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = escapeHtml(input.studentName);
  const safePortal = escapeHtml(input.portalUrl);

  const subjectRowsHtml = input.lowSubjects
    .map(
      (s) =>
        `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(s.subjectCode)} — ${escapeHtml(s.subjectName)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#be123c;">${s.percentage.toFixed(1)}%</td>
        </tr>`,
    )
    .join("");

  const subjectLinesText = input.lowSubjects
    .map((s) => `- ${s.subjectCode} (${s.subjectName}): ${s.percentage.toFixed(1)}%`)
    .join("\n");

  const subject = `Attendance Alert: Your attendance is ${input.overallPercentage.toFixed(1)}% (below 75%)`;

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#1e293b;color:#ffffff;padding:20px 24px;">
      <h1 style="margin:0;font-size:18px;">EduTrack Attendance Notice</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;">Minimum 75% Attendance Policy Reminder</p>
    </div>
    <div style="padding:24px;">
      <p style="margin-top:0;">Dear ${safeName},</p>
      <p>Your recorded attendance across completed sessions is currently <strong>${input.overallPercentage.toFixed(1)}%</strong> (${input.presentCount} of ${input.totalCompletedSessions} sessions), which is below the institutional <strong>75%</strong> threshold.</p>
      ${
        input.lowSubjects.length > 0
          ? `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
              <thead>
                <tr style="background:#f8fafc;text-align:left;">
                  <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Subject</th>
                  <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Attendance</th>
                </tr>
              </thead>
              <tbody>${subjectRowsHtml}</tbody>
            </table>`
          : ""
      }
      <p style="margin:20px 0;">
        <a href="${safePortal}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px;">View My Attendance</a>
      </p>
      <p style="font-size:12px;color:#64748b;margin-bottom:0;">Please contact your course instructor if you need academic guidance.</p>
    </div>
  </div>`;

  const text = [
    `EduTrack Attendance Notice`,
    ``,
    `Dear ${input.studentName},`,
    `Your overall attendance across completed sessions is ${input.overallPercentage.toFixed(1)}% (${input.presentCount}/${input.totalCompletedSessions}), which is below the 75% policy threshold.`,
    input.lowSubjects.length > 0 ? `\nSubjects below 75%:\n${subjectLinesText}` : "",
    ``,
    `View your attendance: ${input.portalUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

export interface TeacherInviteEmailInput {
  inviteeEmail: string;
  department: string;
  inviterName: string;
  inviteUrl: string;
  expiresInHours: number;
}

export function buildTeacherInviteEmail(input: TeacherInviteEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const safeInviter = escapeHtml(input.inviterName);
  const safeDept = escapeHtml(input.department);
  const safeUrl = escapeHtml(input.inviteUrl);

  const subject = "EduTrack faculty invitation";

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#1e293b;color:#ffffff;padding:20px 24px;">
      <h1 style="margin:0;font-size:18px;">EduTrack Faculty Invitation</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;">Student Attendance Management System</p>
    </div>
    <div style="padding:24px;">
      <p style="margin-top:0;">Hello,</p>
      <p><strong>${safeInviter}</strong> has invited you to register as a faculty member in the <strong>${safeDept}</strong> department.</p>
      <p>This invitation is single-use and expires in ${input.expiresInHours} hours. Follow the secure link below to complete teacher registration. After registering, your account will still require approval by an existing teacher before teacher access is granted.</p>
      <p style="margin:20px 0;">
        <a href="${safeUrl}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px;">Complete Teacher Registration</a>
      </p>
      <p style="font-size:12px;color:#64748b;">If you did not expect this invitation, you can ignore this email. This invitation was sent to ${escapeHtml(input.inviteeEmail)}.</p>
    </div>
  </div>`;

  const text = [
    "EduTrack Faculty Invitation",
    "",
    `${input.inviterName} has invited you to register as a faculty member in the ${input.department} department.`,
    `This single-use invitation expires in ${input.expiresInHours} hours.`,
    "",
    `Complete registration: ${input.inviteUrl}`,
    "",
    "Teacher access still requires approval by an existing teacher after registration.",
  ].join("\n");

  return { subject, html, text };
}

export interface TeacherDigestEmailInput {
  teacherName: string;
  subjectCode: string;
  subjectName: string;
  atRiskStudents: Array<{
    studentName: string;
    studentIdNumber: string | null;
    percentage: number;
  }>;
  portalUrl: string;
}

export function buildTeacherDigestEmail(input: TeacherDigestEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const safeTeacher = escapeHtml(input.teacherName);
  const safeSubj = `${escapeHtml(input.subjectCode)} — ${escapeHtml(input.subjectName)}`;
  const safePortal = escapeHtml(input.portalUrl);

  const rowsHtml = input.atRiskStudents
    .map(
      (s) =>
        `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(s.studentName)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(s.studentIdNumber ?? "—")}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#be123c;">${s.percentage.toFixed(1)}%</td>
        </tr>`,
    )
    .join("");

  const rowsText = input.atRiskStudents
    .map(
      (s) =>
        `- ${s.studentName} (${s.studentIdNumber ?? "N/A"}): ${s.percentage.toFixed(1)}%`,
    )
    .join("\n");

  const subject = `Low Attendance Report: ${input.subjectCode} (${input.atRiskStudents.length} student${input.atRiskStudents.length === 1 ? "" : "s"} below 75%)`;

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
      <h1 style="margin:0;font-size:18px;">EduTrack Faculty Digest</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;">${safeSubj}</p>
    </div>
    <div style="padding:24px;">
      <p style="margin-top:0;">Hello ${safeTeacher},</p>
      <p>The following enrolled students in <strong>${safeSubj}</strong> currently have attendance below the <strong>75%</strong> threshold across completed sessions:</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
        <thead>
          <tr style="background:#f8fafc;text-align:left;">
            <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Student</th>
            <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Student ID</th>
            <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Attendance</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <p style="margin:20px 0;">
        <a href="${safePortal}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px;">Open Attendance Reports</a>
      </p>
    </div>
  </div>`;

  const text = [
    `EduTrack Faculty Digest — ${input.subjectCode} (${input.subjectName})`,
    ``,
    `Hello ${input.teacherName},`,
    `Students currently below 75% attendance:`,
    rowsText,
    ``,
    `Open Reports: ${input.portalUrl}`,
  ].join("\n");

  return { subject, html, text };
}
