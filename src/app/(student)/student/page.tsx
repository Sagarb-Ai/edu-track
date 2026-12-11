import Link from "next/link";
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { getStudentAttendanceDashboard } from "@/lib/queries/student-attendance";
import { StatCard } from "@/components/dashboard/stat-card";
import { StudentAttendanceBreakdownChart } from "@/components/dashboard/student/attendance-breakdown-chart";
import { StudentSubjectAttendanceChart } from "@/components/dashboard/student/subject-attendance-chart";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/state-views";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

export default async function StudentDashboardPage() {
  const overview = await getStudentAttendanceDashboard();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Student Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Personal attendance standing calculated strictly from completed sessions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/student/scan"
            className={cn(buttonVariants({ variant: "default" }))}
          >
            <QrCode className="mr-1.5 size-4" />
            Scan QR Attendance
          </Link>
          <Link
            href="/student/attendance"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            Full History & Export
          </Link>
        </div>
      </div>

      {overview.isBelowThreshold && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Attendance Warning — Below 75%</AlertTitle>
          <AlertDescription>
            Your overall attendance across completed sessions is{" "}
            <strong>{overview.overallPercentage.toFixed(1)}%</strong>, which is
            below the 75% minimum institutional threshold.
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Overall Attendance"
          value={`${overview.overallPercentage.toFixed(1)}%`}
          subtitle={`${overview.totalCompletedSessions} completed session(s)`}
          icon={<ShieldCheck className="size-4" />}
          tone={
            overview.totalCompletedSessions === 0
              ? "default"
              : overview.isBelowThreshold
                ? "danger"
                : "success"
          }
        />
        <StatCard
          title="Present Sessions"
          value={String(overview.presentCount)}
          subtitle="Verified completed sessions"
          icon={<CheckCircle2 className="size-4" />}
          tone="success"
        />
        <StatCard
          title="Absent Sessions"
          value={String(overview.absentCount)}
          subtitle="Completed sessions missed"
          icon={<XCircle className="size-4" />}
          tone={overview.absentCount > 0 ? "warning" : "default"}
        />
        <StatCard
          title="Standing"
          value={
            overview.totalCompletedSessions === 0
              ? "Pending"
              : overview.isBelowThreshold
                ? "Warning"
                : "Good"
          }
          subtitle="Minimum policy target: 75%"
          icon={<CalendarCheck className="size-4" />}
          tone={
            overview.totalCompletedSessions === 0
              ? "default"
              : overview.isBelowThreshold
                ? "danger"
                : "success"
          }
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StudentAttendanceBreakdownChart
          presentCount={overview.presentCount}
          absentCount={overview.absentCount}
        />
        <StudentSubjectAttendanceChart data={overview.subjectBreakdown} />
      </div>

      {/* Subject Progress & Recent History */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">Subject-Wise Progress</CardTitle>
            <CardDescription>
              Read-only breakdown against the 75% policy requirement
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {overview.subjectBreakdown.length === 0 ? (
              <EmptyState
                title="No subject attendance yet"
                description="Subject breakdowns appear once sessions are completed."
              />
            ) : (
              overview.subjectBreakdown.map((subj) => (
                <div key={subj.subjectId} className="space-y-2 rounded-lg border p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">
                        {subj.subjectCode} — {subj.subjectName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {subj.presentCount} present / {subj.completedSessions}{" "}
                        completed
                      </p>
                    </div>
                    <StatusBadge
                      status={subj.isBelowThreshold ? "warning" : "good"}
                      customLabel={`${subj.attendancePercentage.toFixed(1)}%`}
                    />
                  </div>
                  <Progress value={subj.attendancePercentage} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Recent Attendance Log</CardTitle>
              <CardDescription>Your latest personal check-ins</CardDescription>
            </div>
            <Link
              href="/student/attendance"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              View All
            </Link>
          </CardHeader>
          <CardContent>
            {overview.recentHistory.length === 0 ? (
              <EmptyState
                title="No attendance records yet"
                description="Your attendance history will populate as sessions occur."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>Date</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead className="text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.recentHistory.slice(0, 6).map((item) => (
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
    </div>
  );
}
