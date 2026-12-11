"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Loader2,
  Plus,
} from "lucide-react";
import {
  createAttendanceSessionAction,
  listAttendanceHistoryAction,
} from "@/lib/actions/teacher-attendance";
import {
  createSessionSchema,
  type CreateSessionInput,
} from "@/lib/validations/attendance";
import type {
  AttendanceSessionSummary,
  SubjectAttendanceStat,
} from "@/types/attendance";
import type { ClassSummary, SubjectSummary } from "@/types/academic";
import { StatCard } from "@/components/dashboard/stat-card";
import { DataTableCard } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "cn";

export function AttendanceHub({
  initialSessions,
  subjectStats,
  overallPercentage,
  classes,
  subjects,
}: {
  initialSessions: AttendanceSessionSummary[];
  subjectStats: SubjectAttendanceStat[];
  overallPercentage: number;
  classes: ClassSummary[];
  subjects: SubjectSummary[];
}) {
  const router = useRouter();
  const [sessions, setSessions] =
    useState<AttendanceSessionSummary[]>(initialSessions);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const todayStr = new Date().toISOString().slice(0, 10);

  const form = useForm<CreateSessionInput>({
    resolver: zodResolver(createSessionSchema),
    defaultValues: {
      classId: classes[0]?.id ?? "",
      subjectId: subjects[0]?.id ?? "",
      sessionDate: todayStr,
      topic: "",
    },
  });

  const selectedClassId = useWatch({ control: form.control, name: "classId" });
  const selectedSubjectId = useWatch({ control: form.control, name: "subjectId" });
  const availableSubjects = useMemo(() => {
    if (!selectedClassId) return subjects;
    const matched = subjects.filter(
      (s) => s.classId === selectedClassId || s.classId === null,
    );
    return matched.length > 0 ? matched : subjects;
  }, [subjects, selectedClassId]);

  const classLabels = useMemo(
    () => new Map(classes.map((c) => [c.id, `${c.code} — ${c.name}`])),
    [classes],
  );
  const subjectLabels = useMemo(
    () => new Map(subjects.map((s) => [s.id, `${s.code} — ${s.name}`])),
    [subjects],
  );

  const filteredSessions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (classFilter !== "all" && s.classId !== classFilter) return false;
      if (!term) return true;
      return (
        s.subjectCode.toLowerCase().includes(term) ||
        s.subjectName.toLowerCase().includes(term) ||
        s.className.toLowerCase().includes(term) ||
        (s.topic ?? "").toLowerCase().includes(term)
      );
    });
  }, [sessions, search, statusFilter, classFilter]);

  function handleCreateSession(values: CreateSessionInput) {
    setFeedback(null);
    startTransition(async () => {
      const res = await createAttendanceSessionAction(values);
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setCreateOpen(false);
      const refreshed = await listAttendanceHistoryAction();
      if (refreshed.ok) setSessions(refreshed.data);
      router.push(`/teacher/attendance/${res.data.id}`);
    });
  }

  const completedCount = sessions.filter((s) => s.status === "completed").length;
  const openCount = sessions.filter((s) => s.status === "open").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Attendance Sessions & History
          </h1>
          <p className="text-sm text-muted-foreground">
            Create sessions, record manual or QR attendance, and review subject statistics.
          </p>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          disabled={classes.length === 0 || subjects.length === 0}
        >
          <Plus className="mr-1.5 size-4" />
          New Attendance Session
        </Button>
      </div>

      {(classes.length === 0 || subjects.length === 0) && (
        <Alert>
          <AlertCircle className="size-4" />
          <AlertDescription>
            Create at least one Class and one Subject before starting an
            attendance session.
          </AlertDescription>
        </Alert>
      )}

      {feedback && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Overall Attendance Rate"
          value={`${overallPercentage.toFixed(1)}%`}
          subtitle="Completed sessions only"
          icon={<CheckCircle2 className="size-4" />}
          tone={
            completedCount === 0
              ? "default"
              : overallPercentage < 75
                ? "danger"
                : "success"
          }
        />
        <StatCard
          title="Completed Sessions"
          value={String(completedCount)}
          subtitle="Included in official percentages"
          icon={<CalendarCheck className="size-4" />}
        />
        <StatCard
          title="Open Sessions"
          value={String(openCount)}
          subtitle="Active for manual & QR check-in"
          icon={<CalendarCheck className="size-4" />}
          tone={openCount > 0 ? "warning" : "default"}
        />
      </div>

      {/* Subject-wise breakdown */}
      {subjectStats.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subject-Wise Attendance Summary</CardTitle>
            <CardDescription>
              Aggregated strictly from completed sessions
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {subjectStats.map((stat) => (
              <div
                key={stat.subjectId}
                className="flex flex-col justify-between rounded-lg border p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-muted-foreground">
                      {stat.subjectCode} • {stat.className}
                    </p>
                    <p className="font-semibold text-foreground">
                      {stat.subjectName}
                    </p>
                  </div>
                  <StatusBadge
                    status={stat.isBelowThreshold ? "warning" : "good"}
                    customLabel={`${stat.attendancePercentage.toFixed(1)}%`}
                  />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {stat.completedSessions} completed session(s) • {stat.presentCount} present / {stat.absentCount} absent
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <DataTableCard
        title="Attendance History"
        description={`${filteredSessions.length} session(s) found`}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search subject, class, or topic..."
        isEmpty={filteredSessions.length === 0}
        emptyTitle="No attendance sessions match"
        emptyDescription="Start a new attendance session or adjust your filters."
        filterSlot={
          <>
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v ?? "all")}
            >
              <SelectTrigger className="w-36">
                <SelectValue>
                  {(v) =>
                    v === "all" || !v
                      ? "All Status"
                      : v === "open"
                        ? "Open"
                        : "Completed"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={classFilter}
              onValueChange={(v) => setClassFilter(v ?? "all")}
            >
              <SelectTrigger className="w-44">
                <SelectValue>
                  {(v) =>
                    v === "all" || !v ? "All Classes" : (classLabels.get(v) ?? v)
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classes</SelectItem>
                {classes.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>
                    {cls.code} — {cls.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        columns={[
          { key: "date", label: "Date" },
          { key: "classSubject", label: "Class & Subject" },
          { key: "topic", label: "Topic" },
          { key: "counts", label: "Present / Absent" },
          { key: "status", label: "Status" },
          { key: "action", label: "Manage", className: "text-right" },
        ]}
      >
        {filteredSessions.map((sess) => (
          <TableRow key={sess.id}>
            <TableCell className="font-medium">{sess.sessionDate}</TableCell>
            <TableCell>
              <div className="font-medium">
                {sess.subjectCode} — {sess.subjectName}
              </div>
              <div className="text-xs text-muted-foreground">
                {sess.classCode} • {sess.className}
              </div>
            </TableCell>
            <TableCell className="text-sm text-muted-foreground">
              {sess.topic ?? "—"}
            </TableCell>
            <TableCell className="text-xs">
              <span className="font-semibold text-emerald-700">
                {sess.presentCount} P
              </span>{" "}
              /{" "}
              <span className="font-semibold text-rose-700">
                {sess.absentCount} A
              </span>{" "}
              <span className="text-muted-foreground">
                ({sess.enrolledCount} enrolled)
              </span>
            </TableCell>
            <TableCell>
              <StatusBadge status={sess.status} />
            </TableCell>
            <TableCell className="text-right">
              <Link
                href={`/teacher/attendance/${sess.id}`}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                {sess.status === "open" ? "Mark / QR" : "View / Edit"}
                <ArrowRight className="ml-1.5 size-3.5" />
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </DataTableCard>

      {/* Create Session Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Attendance Session</DialogTitle>
            <DialogDescription>
              Select class, subject, and date to load enrolled students.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={form.handleSubmit(handleCreateSession)}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Class</Label>
              <Select
                value={selectedClassId}
                onValueChange={(v) => {
                  const val = v ?? "";
                  form.setValue("classId", val);
                  const firstSubj = subjects.find(
                    (s) => s.classId === val || s.classId === null,
                  );
                  if (firstSubj) form.setValue("subjectId", firstSubj.id);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(v) => (v ? (classLabels.get(v) ?? v) : "Select class")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {classes.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.code} — {cls.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.classId && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.classId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Subject</Label>
              <Select
                value={selectedSubjectId}
                onValueChange={(v) => form.setValue("subjectId", v ?? "")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(v) => (v ? (subjectLabels.get(v) ?? v) : "Select subject")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {availableSubjects.map((subj) => (
                    <SelectItem key={subj.id} value={subj.id}>
                      {subj.code} — {subj.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.subjectId && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.subjectId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="session-date">Session Date</Label>
              <Input
                id="session-date"
                type="date"
                {...form.register("sessionDate")}
              />
              {form.formState.errors.sessionDate && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.sessionDate.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="session-topic">Topic (Optional)</Label>
              <Input
                id="session-topic"
                {...form.register("topic")}
                placeholder="e.g., Process Scheduling & Deadlocks"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Create & Open Sheet
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
