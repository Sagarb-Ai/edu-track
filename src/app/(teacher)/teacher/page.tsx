import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Plus,
  Users,
} from "lucide-react";
import { getTeacherDashboardOverviewAction } from "@/lib/actions/teacher-attendance";
import { StatCard } from "@/components/dashboard/stat-card";
import { AttendanceTrendChart } from "@/components/dashboard/teacher/attendance-trend-chart";
import { SubjectComparisonChart } from "@/components/dashboard/teacher/subject-comparison-chart";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState, ErrorState } from "@/components/shared/state-views";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

export default async function TeacherDashboardPage() {
  const result = await getTeacherDashboardOverviewAction();

  if (!result.ok) {
    return (
      <ErrorState
        title="Unable to load teacher dashboard"
        message={result.error}
      />
    );
  }

  const overview = result.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Faculty Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Overview of enrolled students, completed sessions, and 75% attendance compliance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/teacher/attendance"
            className={cn(buttonVariants({ variant: "default" }))}
          >
            <Plus className="mr-1.5 size-4" />
            Take Attendance
          </Link>
          <Link
            href="/teacher/students"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            Manage Students
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Students"
          value={String(overview.totalStudents)}
          subtitle={`${overview.totalClasses} classes • ${overview.totalSubjects} subjects`}
          icon={<Users className="size-4" />}
        />
        <StatCard
          title="Overall Attendance"
          value={`${overview.overallAttendancePercentage.toFixed(1)}%`}
          subtitle={`Across ${overview.completedSessionsCount} completed session(s)`}
          icon={<CheckCircle2 className="size-4" />}
          tone={
            overview.completedSessionsCount === 0
              ? "default"
              : overview.overallAttendancePercentage < 75
                ? "danger"
                : "success"
          }
        />
        <StatCard
          title="Active Open Sessions"
          value={String(overview.openSessionsCount)}
          subtitle="Pending final review & closure"
          icon={<CalendarCheck className="size-4" />}
          tone={overview.openSessionsCount > 0 ? "warning" : "default"}
        />
        <StatCard
          title="Students Below 75%"
          value={String(overview.atRiskStudentsCount)}
          subtitle="Require academic follow-up"
          icon={<AlertTriangle className="size-4" />}
          tone={overview.atRiskStudentsCount > 0 ? "danger" : "success"}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AttendanceTrendChart data={overview.weeklyTrend} />
        <SubjectComparisonChart data={overview.subjectStats} />
      </div>

      {/* Tables */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Recent Attendance Sessions</CardTitle>
              <CardDescription>
                Open and completed sessions across classes
              </CardDescription>
            </div>
            <Link
              href="/teacher/attendance"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              View All
            </Link>
          </CardHeader>
          <CardContent>
            {overview.recentSessions.length === 0 ? (
              <EmptyState
                title="No attendance sessions yet"
                description="Create a session from the Attendance module to start tracking."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>Date</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.recentSessions.map((session) => (
                      <TableRow key={session.id}>
                        <TableCell className="font-medium">
                          {session.sessionDate}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{session.subjectCode}</div>
                          <div className="text-xs text-muted-foreground">
                            {session.className}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={session.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Link
                            href={`/teacher/attendance/${session.id}`}
                            className={cn(
                              buttonVariants({ variant: "ghost", size: "sm" }),
                            )}
                          >
                            Open
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Students Below 75% Threshold
              </CardTitle>
              <CardDescription>
                Calculated strictly from completed sessions
              </CardDescription>
            </div>
            <Link
              href="/teacher/reports"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <BookOpen className="mr-1.5 size-3.5" />
              Reports
            </Link>
          </CardHeader>
          <CardContent>
            {overview.atRiskStudents.length === 0 ? (
              <EmptyState
                title="No at-risk students"
                description="All students with completed sessions currently meet the 75% threshold."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>Student</TableHead>
                      <TableHead>Completed</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Standing</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.atRiskStudents.map((stu) => (
                      <TableRow key={stu.studentId}>
                        <TableCell>
                          <Link
                            href={`/teacher/students/${stu.studentId}`}
                            className="font-medium hover:underline"
                          >
                            {stu.studentName}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {stu.studentIdNumber ?? "No ID"}
                          </div>
                        </TableCell>
                        <TableCell>
                          {stu.presentCount}/{stu.completedSessions}
                        </TableCell>
                        <TableCell className="font-semibold text-rose-600">
                          {stu.attendancePercentage.toFixed(1)}%
                        </TableCell>
                        <TableCell>
                          <StatusBadge status="warning" />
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
