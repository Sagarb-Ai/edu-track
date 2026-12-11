import { z } from "zod";

export const createSessionSchema = z.object({
  classId: z.string().uuid("Select a valid class"),
  subjectId: z.string().uuid("Select a valid subject"),
  sessionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Session date must be YYYY-MM-DD"),
  topic: z.string().trim().max(200).optional().or(z.literal("")),
});

export const attendanceMarkSchema = z.object({
  studentId: z.string().uuid(),
  status: z.enum(["present", "absent"]),
});

export const saveAttendanceSchema = z
  .object({
    sessionId: z.string().uuid(),
    records: z.array(attendanceMarkSchema).min(1, "At least one attendance mark is required"),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (const item of data.records) {
      if (seen.has(item.studentId)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate student attendance entry detected for ${item.studentId}`,
          path: ["records"],
        });
        return;
      }
      seen.add(item.studentId);
    }
  });

export const closeSessionSchema = z.object({
  sessionId: z.string().uuid(),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type SaveAttendanceInput = z.infer<typeof saveAttendanceSchema>;
