import { describe, expect, it } from "vitest";
import {
  aggregateStudentAttendance,
  aggregateTeacherAttendanceStats,
  calculateAttendancePercentage,
  deduplicateAttendanceRecords,
  isBelowAttendanceThreshold,
  type RawRecordForCalculation,
  type RawSessionForCalculation,
} from "@/lib/attendance/calculations";

describe("Phase 4 Attendance Calculations", () => {
  it("calculates present / totalCompleted * 100 accurately and handles 0 sessions", () => {
    expect(calculateAttendancePercentage(0, 0)).toBe(0);
    expect(calculateAttendancePercentage(3, 4)).toBe(75);
    expect(calculateAttendancePercentage(2, 3)).toBe(66.67);
    expect(calculateAttendancePercentage(4, 4)).toBe(100);
  });

  it("enforces 75% warning threshold only when completed sessions exist", () => {
    expect(isBelowAttendanceThreshold(0, 0)).toBe(false);
    expect(isBelowAttendanceThreshold(74.99, 4)).toBe(true);
    expect(isBelowAttendanceThreshold(75, 4)).toBe(false);
    expect(isBelowAttendanceThreshold(90, 10)).toBe(false);
  });

  it("excludes open sessions from student percentages and prevents duplicate record inflation", () => {
    const sessions: RawSessionForCalculation[] = [
      {
        id: "s1",
        classId: "c1",
        className: "CS-A",
        subjectId: "sub1",
        subjectCode: "CS-304",
        subjectName: "OS",
        sessionDate: "2026-10-01",
        topic: "Intro",
        status: "completed",
      },
      {
        id: "s2",
        classId: "c1",
        className: "CS-A",
        subjectId: "sub1",
        subjectCode: "CS-304",
        subjectName: "OS",
        sessionDate: "2026-10-02",
        topic: "Threads",
        status: "completed",
      },
      {
        id: "s3",
        classId: "c1",
        className: "CS-A",
        subjectId: "sub1",
        subjectCode: "CS-304",
        subjectName: "OS",
        sessionDate: "2026-10-03",
        topic: "Locks",
        status: "completed",
      },
      {
        id: "s4-open",
        classId: "c1",
        className: "CS-A",
        subjectId: "sub1",
        subjectCode: "CS-304",
        subjectName: "OS",
        sessionDate: "2026-10-04",
        topic: "Live",
        status: "open",
      },
    ];

    const records: RawRecordForCalculation[] = [
      { id: "r1", sessionId: "s1", studentId: "stu1", status: "present" },
      // Duplicate record for same (s1, stu1) must be ignored
      { id: "r1-dup", sessionId: "s1", studentId: "stu1", status: "present" },
      { id: "r2", sessionId: "s2", studentId: "stu1", status: "present" },
      { id: "r3", sessionId: "s3", studentId: "stu1", status: "absent" },
      // Open session mark must NOT count toward percentage yet
      { id: "r4", sessionId: "s4-open", studentId: "stu1", status: "present" },
    ];

    expect(deduplicateAttendanceRecords(records)).toHaveLength(4);

    const overview = aggregateStudentAttendance({
      studentId: "stu1",
      sessions,
      records,
    });

    expect(overview.presentCount).toBe(2);
    expect(overview.absentCount).toBe(1);
    expect(overview.totalCompletedSessions).toBe(3);
    expect(overview.overallPercentage).toBe(66.67);
    expect(overview.isBelowThreshold).toBe(true);
    expect(overview.subjectBreakdown).toHaveLength(1);
    expect(overview.subjectBreakdown[0]?.attendancePercentage).toBe(66.67);
    // History still includes open session record for visibility
    expect(overview.recentHistory).toHaveLength(4);
  });

  it("aggregates teacher subject-wise and overall stats from completed sessions only", () => {
    const sessions: RawSessionForCalculation[] = [
      {
        id: "s1",
        classId: "c1",
        className: "CS-A",
        subjectId: "sub1",
        subjectCode: "CS-304",
        subjectName: "OS",
        sessionDate: "2026-10-01",
        topic: null,
        status: "completed",
      },
      {
        id: "s2",
        classId: "c1",
        className: "CS-A",
        subjectId: "sub2",
        subjectCode: "CS-312",
        subjectName: "DBMS",
        sessionDate: "2026-10-02",
        topic: null,
        status: "completed",
      },
      {
        id: "s3-open",
        classId: "c1",
        className: "CS-A",
        subjectId: "sub2",
        subjectCode: "CS-312",
        subjectName: "DBMS",
        sessionDate: "2026-10-03",
        topic: null,
        status: "open",
      },
    ];

    const records: RawRecordForCalculation[] = [
      { id: "1", sessionId: "s1", studentId: "stu1", status: "present" },
      { id: "2", sessionId: "s1", studentId: "stu2", status: "absent" },
      { id: "3", sessionId: "s2", studentId: "stu1", status: "present" },
      { id: "4", sessionId: "s2", studentId: "stu2", status: "present" },
      { id: "5", sessionId: "s3-open", studentId: "stu2", status: "absent" },
    ];

    const stats = aggregateTeacherAttendanceStats({
      sessions,
      records,
      students: [
        { id: "stu1", fullName: "Alice", studentIdNumber: "1", department: "CS" },
        { id: "stu2", fullName: "Bob", studentIdNumber: "2", department: "CS" },
      ],
    });

    expect(stats.completedSessionsCount).toBe(2);
    expect(stats.totalPresent).toBe(3);
    expect(stats.totalAbsent).toBe(1);
    expect(stats.overallPercentage).toBe(75);
    expect(stats.subjectStats).toHaveLength(2);
    expect(stats.studentSummaries.find((s) => s.studentId === "stu2")?.attendancePercentage).toBe(50);
    expect(stats.studentSummaries.find((s) => s.studentId === "stu2")?.isBelowThreshold).toBe(true);
  });
});
