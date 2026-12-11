"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
} from "lucide-react";
import { fetchTeacherReportAction } from "@/lib/actions/reports";
import type { TeacherAttendanceReport } from "@/lib/reports/attendance-reports";
import { downloadCsvFile } from "@/lib/reports/export-csv";
import { downloadPdfReport } from "@/lib/reports/export-pdf";
import type { ClassSummary, SubjectSummary } from "@/types/academic";
import { StatCard } from "@/components/dashboard/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState, ErrorState } from "@/components/shared/state-views";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function TeacherReportsView({
  initialReport,
  classes,
  subjects,
}: {
  initialReport: TeacherAttendanceReport;
  classes: ClassSummary[];
  subjects: SubjectSummary[];
}) {
  const [report, setReport] = useState<TeacherAttendanceReport>(initialReport);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [classId, setClassId] = useState("all");
  const [subjectId, setSubjectId] = useState("all");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const classLabels = useMemo(
    () => new Map(classes.map((c) => [c.id, `${c.code} — ${c.name}`])),
    [classes],
  );
  const subjectLabels = useMemo(
    () => new Map(subjects.map((s) => [s.id, `${s.code} — ${s.name}`])),
    [subjects],
  );

  function applyFilters() {
    setError(null);
    startTransition(async () => {
      const res = await fetchTeacherReportAction({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        classId,
        subjectId,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setReport(res.data);
    });
  }

  function resetFilters() {
    setDateFrom("");
    setDateTo("");
    setClassId("all");
    setSubjectId("all");
    setError(null);
    startTransition(async () => {
      const res = await fetchTeacherReportAction({});
      if (res.ok) setReport(res.data);
      else setError(res.error);
    });
  }

  const filterSummaryText = `Date: ${dateFrom || "Start"} to ${dateTo || "Present"} | Class: ${classId === "all" ? "All" : (classLabels.get(classId) ?? classId)} | Subject: ${subjectId === "all" ? "All" : (subjectLabels.get(subjectId) ?? subjectId)}`;

  function exportStudentCsv() {
    downloadCsvFile(
      "student-attendance-report.csv",
      [
        "Student Name",
        "Student ID",
        "Department",
        "Completed Marks",
        "Present",
        "Absent",
        "Attendance %",
        "Threshold Status",
      ],
      report.studentReport.map((s) => [
        s.studentName,
        s.studentIdNumber ?? "",
        s.department ?? "",
        s.completedSessions,
        s.presentCount,
        s.absentCount,
        `${s.attendancePercentage.toFixed(2)}%`,
        s.isBelowThreshold ? "Below 75% Warning" : "Good Standing",
      ]),
    );
  }

  function exportSubjectCsv() {
    downloadCsvFile(
      "subject-attendance-report.csv",
      [
        "Subject Code",
        "Subject Name",
        "Class",
        "Completed Sessions",
        "Present",
        "Absent",
        "Attendance %",
      ],
      report.subjectReport.map((s) => [
        s.subjectCode,
        s.subjectName,
        s.className,
        s.completedSessions,
        s.presentCount,
        s.absentCount,
        `${s.attendancePercentage.toFixed(2)}%`,
      ]),
    );
  }

  function exportStudentPdf() {
    downloadPdfReport({
      filename: "student-attendance-report.pdf",
      title: "EduTrack — Student Attendance Report",
      subtitle: filterSummaryText,
      summaryMetrics: [
        {
          label: "Overall Attendance",
          value: `${report.overallSummary.overallPercentage.toFixed(1)}%`,
        },
        {
          label: "Completed Sessions",
          value: String(report.overallSummary.completedSessionsCount),
        },
        {
          label: "Below 75%",
          value: String(report.overallSummary.atRiskStudentsCount),
        },
      ],
      headers: [
        "Student",
        "ID",
        "Department",
        "Sessions",
        "Present",
        "Absent",
        "Rate",
        "Standing",
      ],
      rows: report.studentReport.map((s) => [
        s.studentName,
        s.studentIdNumber ?? "—",
        s.department ?? "—",
        s.completedSessions,
        s.presentCount,
        s.absentCount,
        `${s.attendancePercentage.toFixed(1)}%`,
        s.isBelowThreshold ? "Below 75%" : "Good Standing",
      ]),
    });
  }

  function exportSubjectPdf() {
    downloadPdfReport({
      filename: "subject-attendance-report.pdf",
      title: "EduTrack — Subject-Wise Attendance Report",
      subtitle: filterSummaryText,
      summaryMetrics: [
        {
          label: "Overall Attendance",
          value: `${report.overallSummary.overallPercentage.toFixed(1)}%`,
        },
        {
          label: "Completed Sessions",
          value: String(report.overallSummary.completedSessionsCount),
        },
      ],
      headers: [
        "Code",
        "Subject",
        "Class",
        "Sessions",
        "Present",
        "Absent",
        "Rate",
      ],
      rows: report.subjectReport.map((s) => [
        s.subjectCode,
        s.subjectName,
        s.className,
        s.completedSessions,
        s.presentCount,
        s.absentCount,
        `${s.attendancePercentage.toFixed(1)}%`,
      ]),
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Attendance Reports & Exports
        </h1>
        <p className="text-sm text-muted-foreground">
          Server-computed summaries using completed sessions only. Export to CSV or PDF.
        </p>
      </div>

      {/* Date & Scope Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="size-4 text-primary" />
            Filter Report Scope
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="report-from">From Date</Label>
            <Input
              id="report-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="report-to">To Date</Label>
            <Input
              id="report-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Class</Label>
            <Select
              value={classId}
              onValueChange={(v) => setClassId(v ?? "all")}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  {(v) =>
                    v === "all" || !v ? "All Classes" : (classLabels.get(v) ?? v)
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classes</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Subject</Label>
            <Select
              value={subjectId}
              onValueChange={(v) => setSubjectId(v ?? "all")}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  {(v) =>
                    v === "all" || !v
                      ? "All Subjects"
                      : (subjectLabels.get(v) ?? v)
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Subjects</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button
              type="button"
              onClick={applyFilters}
              disabled={isPending}
              className="flex-1"
            >
              {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Apply
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={resetFilters}
              disabled={isPending}
            >
              Reset
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorState message={error} onRetry={applyFilters} />}

      {/* Overall Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Overall Attendance"
          value={`${report.overallSummary.overallPercentage.toFixed(1)}%`}
          subtitle="Completed sessions in range"
          icon={<CheckCircle2 className="size-4" />}
          tone={
            report.overallSummary.completedSessionsCount === 0
              ? "default"
              : report.overallSummary.overallPercentage < 75
                ? "danger"
                : "success"
          }
        />
        <StatCard
          title="Completed Sessions"
          value={String(report.overallSummary.completedSessionsCount)}
          subtitle="Sessions evaluated"
          icon={<Calendar className="size-4" />}
        />
        <StatCard
          title="Present / Absent Marks"
          value={`${report.overallSummary.totalPresent} / ${report.overallSummary.totalAbsent}`}
          subtitle="Verified attendance marks"
          icon={<Download className="size-4" />}
        />
        <StatCard
          title="Students Below 75%"
          value={String(report.overallSummary.atRiskStudentsCount)}
          subtitle="Flagged by threshold rule"
          icon={<AlertTriangle className="size-4" />}
          tone={report.overallSummary.atRiskStudentsCount > 0 ? "danger" : "success"}
        />
      </div>

      <Tabs defaultValue="students">
        <TabsList>
          <TabsTrigger value="students">Student Attendance Report</TabsTrigger>
          <TabsTrigger value="subjects">Subject-Wise Report</TabsTrigger>
        </TabsList>

        <TabsContent value="students" className="mt-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Student Attendance Report
                </CardTitle>
                <CardDescription>
                  Individual attendance totals and 75% threshold standing
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={exportStudentCsv}
                  disabled={report.studentReport.length === 0}
                >
                  <FileSpreadsheet className="mr-1.5 size-4" />
                  Export CSV
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={exportStudentPdf}
                  disabled={report.studentReport.length === 0}
                >
                  <FileText className="mr-1.5 size-4" />
                  Export PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {report.studentReport.length === 0 ? (
                <EmptyState
                  title="No student report records"
                  description="No student attendance data matched the selected date range."
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead>Student</TableHead>
                        <TableHead>ID</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Present</TableHead>
                        <TableHead>Absent</TableHead>
                        <TableHead>Rate</TableHead>
                        <TableHead>Standing</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.studentReport.map((stu) => (
                        <TableRow key={stu.studentId}>
                          <TableCell className="font-medium">
                            {stu.studentName}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {stu.studentIdNumber ?? "—"}
                          </TableCell>
                          <TableCell>{stu.department ?? "—"}</TableCell>
                          <TableCell>{stu.presentCount}</TableCell>
                          <TableCell>{stu.absentCount}</TableCell>
                          <TableCell className="font-semibold">
                            {stu.attendancePercentage.toFixed(1)}%
                          </TableCell>
                          <TableCell>
                            {stu.completedSessions === 0 ? (
                              <span className="text-xs text-muted-foreground">
                                No sessions
                              </span>
                            ) : (
                              <StatusBadge
                                status={stu.isBelowThreshold ? "warning" : "good"}
                              />
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subjects" className="mt-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Subject-Wise Attendance Report
                </CardTitle>
                <CardDescription>
                  Completed session breakdown by course subject
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={exportSubjectCsv}
                  disabled={report.subjectReport.length === 0}
                >
                  <FileSpreadsheet className="mr-1.5 size-4" />
                  Export CSV
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={exportSubjectPdf}
                  disabled={report.subjectReport.length === 0}
                >
                  <FileText className="mr-1.5 size-4" />
                  Export PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {report.subjectReport.length === 0 ? (
                <EmptyState
                  title="No subject report data"
                  description="Complete at least one session within the selected filter range."
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead>Code</TableHead>
                        <TableHead>Subject</TableHead>
                        <TableHead>Class</TableHead>
                        <TableHead>Sessions</TableHead>
                        <TableHead>Present</TableHead>
                        <TableHead>Absent</TableHead>
                        <TableHead>Rate</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.subjectReport.map((subj) => (
                        <TableRow key={subj.subjectId}>
                          <TableCell className="font-mono text-xs">
                            {subj.subjectCode}
                          </TableCell>
                          <TableCell className="font-medium">
                            {subj.subjectName}
                          </TableCell>
                          <TableCell>{subj.className}</TableCell>
                          <TableCell>{subj.completedSessions}</TableCell>
                          <TableCell>{subj.presentCount}</TableCell>
                          <TableCell>{subj.absentCount}</TableCell>
                          <TableCell>
                            <StatusBadge
                              status={subj.isBelowThreshold ? "warning" : "good"}
                              customLabel={`${subj.attendancePercentage.toFixed(1)}%`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
