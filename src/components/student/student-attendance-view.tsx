"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  XCircle,
} from "lucide-react";
import { fetchStudentReportAction } from "@/lib/actions/reports";
import { downloadCsvFile } from "@/lib/reports/export-csv";
import { downloadPdfReport } from "@/lib/reports/export-pdf";
import type { StudentDashboardOverview } from "@/types/attendance";
import { StatCard } from "@/components/dashboard/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState, ErrorState } from "@/components/shared/state-views";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function StudentAttendanceView({
  initialOverview,
  studentName,
}: {
  initialOverview: StudentDashboardOverview;
  studentName: string;
}) {
  const [overview, setOverview] =
    useState<StudentDashboardOverview>(initialOverview);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function applyFilter() {
    setError(null);
    startTransition(async () => {
      const res = await fetchStudentReportAction({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOverview(res.data);
    });
  }

  function resetFilter() {
    setDateFrom("");
    setDateTo("");
    setError(null);
    startTransition(async () => {
      const res = await fetchStudentReportAction({});
      if (res.ok) setOverview(res.data);
      else setError(res.error);
    });
  }

  function exportOwnCsv() {
    downloadCsvFile(
      "my-attendance-history.csv",
      ["Date", "Class", "Subject Code", "Subject Name", "Session Status", "Method", "Status"],
      overview.recentHistory.map((h) => [
        h.sessionDate,
        h.className,
        h.subjectCode,
        h.subjectName,
        h.sessionStatus,
        h.source,
        h.status,
      ]),
    );
  }

  function exportOwnPdf() {
    downloadPdfReport({
      filename: "my-attendance-report.pdf",
      title: `EduTrack — Personal Attendance Report (${studentName})`,
      subtitle: `Date range: ${dateFrom || "Start"} to ${dateTo || "Present"}`,
      summaryMetrics: [
        {
          label: "Overall Rate",
          value: `${overview.overallPercentage.toFixed(1)}%`,
        },
        { label: "Present", value: String(overview.presentCount) },
        { label: "Absent", value: String(overview.absentCount) },
        {
          label: "Completed Sessions",
          value: String(overview.totalCompletedSessions),
        },
      ],
      headers: ["Date", "Subject", "Class", "Session", "Method", "Status"],
      rows: overview.recentHistory.map((h) => [
        h.sessionDate,
        `${h.subjectCode} - ${h.subjectName}`,
        h.className,
        h.sessionStatus,
        h.source,
        h.status,
      ]),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Attendance</h1>
          <p className="text-sm text-muted-foreground">
            Read-only personal attendance records and subject-wise percentages.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportOwnCsv}
            disabled={overview.recentHistory.length === 0}
          >
            <FileSpreadsheet className="mr-1.5 size-4" />
            Export CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportOwnPdf}
            disabled={overview.recentHistory.length === 0}
          >
            <FileText className="mr-1.5 size-4" />
            Export PDF
          </Button>
        </div>
      </div>

      {overview.isBelowThreshold && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Below 75% Policy Threshold</AlertTitle>
          <AlertDescription>
            Your overall attendance in completed sessions is{" "}
            <strong>{overview.overallPercentage.toFixed(1)}%</strong>.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="size-4 text-primary" />
            Date Filter
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="stu-from">From</Label>
            <Input
              id="stu-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stu-to">To</Label>
            <Input
              id="stu-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button
              type="button"
              onClick={applyFilter}
              disabled={isPending}
              className="flex-1"
            >
              {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Apply Filter
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={resetFilter}
              disabled={isPending}
            >
              Reset
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorState message={error} onRetry={applyFilter} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Overall Attendance"
          value={`${overview.overallPercentage.toFixed(1)}%`}
          subtitle={`${overview.totalCompletedSessions} completed session(s)`}
          icon={<CalendarCheck className="size-4" />}
          tone={
            overview.totalCompletedSessions === 0
              ? "default"
              : overview.isBelowThreshold
                ? "danger"
                : "success"
          }
        />
        <StatCard
          title="Present Count"
          value={String(overview.presentCount)}
          subtitle="Completed sessions attended"
          icon={<CheckCircle2 className="size-4" />}
          tone="success"
        />
        <StatCard
          title="Absent Count"
          value={String(overview.absentCount)}
          subtitle="Completed sessions missed"
          icon={<XCircle className="size-4" />}
          tone={overview.absentCount > 0 ? "warning" : "default"}
        />
      </div>

      {/* Subject-wise breakdown */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Subject-Wise Percentages</CardTitle>
          <CardDescription>
            Calculated exclusively from completed sessions
          </CardDescription>
        </CardHeader>
        <CardContent>
          {overview.subjectBreakdown.length === 0 ? (
            <EmptyState
              title="No completed subjects yet"
              description="Subject percentages appear once your classes complete sessions."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Subject</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Present</TableHead>
                    <TableHead>Absent</TableHead>
                    <TableHead>Completed</TableHead>
                    <TableHead className="text-right">Percentage</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.subjectBreakdown.map((s) => (
                    <TableRow key={s.subjectId}>
                      <TableCell>
                        <div className="font-medium">{s.subjectCode}</div>
                        <div className="text-xs text-muted-foreground">
                          {s.subjectName}
                        </div>
                      </TableCell>
                      <TableCell>{s.className}</TableCell>
                      <TableCell>{s.presentCount}</TableCell>
                      <TableCell>{s.absentCount}</TableCell>
                      <TableCell>{s.completedSessions}</TableCell>
                      <TableCell className="text-right">
                        <StatusBadge
                          status={s.isBelowThreshold ? "warning" : "good"}
                          customLabel={`${s.attendancePercentage.toFixed(1)}%`}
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

      {/* Personal Attendance History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Personal Attendance History</CardTitle>
          <CardDescription>
            Chronological log of all your recorded sessions
          </CardDescription>
        </CardHeader>
        <CardContent>
          {overview.recentHistory.length === 0 ? (
            <EmptyState
              title="No attendance history"
              description="No attendance records found for the selected filter range."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Date</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Topic</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.recentHistory.map((item) => (
                    <TableRow key={item.recordId}>
                      <TableCell className="font-medium">
                        {item.sessionDate}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{item.subjectCode}</div>
                        <div className="text-xs text-muted-foreground">
                          {item.subjectName}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item.topic ?? "—"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={item.sessionStatus} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={item.source} />
                      </TableCell>
                      <TableCell className="text-right">
                        <StatusBadge status={item.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
