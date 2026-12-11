"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  Save,
  XCircle,
} from "lucide-react";
import {
  closeAttendanceSessionAction,
  saveAttendanceAction,
  type SessionMarkingSheet,
} from "@/lib/actions/teacher-attendance";
import type { AttendanceSource, AttendanceStatus } from "@/types/attendance";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/state-views";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

interface StudentRowState {
  studentId: string;
  fullName: string;
  email: string;
  studentIdNumber: string | null;
  status: AttendanceStatus | null;
  source: AttendanceSource | null;
  checkedInAt: string | null;
}

export function SessionMarkingClient({
  initialSheet,
}: {
  initialSheet: SessionMarkingSheet;
}) {
  const [session, setSession] = useState(initialSheet.session);
  const [rows, setRows] = useState<StudentRowState[]>(initialSheet.students);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // QR state
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrExpiresAt, setQrExpiresAt] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [isGeneratingQr, setIsGeneratingQr] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (r) =>
        r.fullName.toLowerCase().includes(term) ||
        r.email.toLowerCase().includes(term) ||
        (r.studentIdNumber ?? "").toLowerCase().includes(term),
    );
  }, [rows, search]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let unmarked = 0;
    let qr = 0;
    for (const r of rows) {
      if (r.status === "present") present += 1;
      else if (r.status === "absent") absent += 1;
      else unmarked += 1;
      if (r.source === "qr") qr += 1;
    }
    return { present, absent, unmarked, qr };
  }, [rows]);

  // Countdown tick for active 90s QR code
  useEffect(() => {
    if (!qrExpiresAt) return;

    const timer = setInterval(() => {
      const diff = Math.max(
        0,
        Math.ceil((new Date(qrExpiresAt).getTime() - Date.now()) / 1000),
      );
      setRemainingSeconds(diff);
    }, 1000);
    return () => clearInterval(timer);
  }, [qrExpiresAt]);

  const refreshQrCheckInStatus = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/teacher/attendance/${session.id}/qr`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.roster)) {
        const statusById = new Map<
          string,
          {
            status: AttendanceStatus | null;
            source: AttendanceSource | null;
            checkedInAt: string | null;
          }
        >(
          data.roster.map(
            (item: {
              studentId: string;
              status: AttendanceStatus | null;
              source: AttendanceSource | null;
              checkedInAt: string | null;
            }) => [item.studentId, item],
          ),
        );

        setRows((prev) =>
          prev.map((row) => {
            const incoming = statusById.get(row.studentId);
            if (!incoming) return row;
            if (incoming.source === "qr" && incoming.status === "present") {
              return {
                ...row,
                status: incoming.status,
                source: incoming.source,
                checkedInAt: incoming.checkedInAt,
              };
            }
            return row;
          }),
        );
      }
    } catch {
      // Silent background poll failure
    }
  }, [session.id]);

  // Poll live QR check-ins while QR is displayed and session is open
  useEffect(() => {
    if (!qrDataUrl || session.status !== "open") return;
    const interval = setInterval(() => {
      void refreshQrCheckInStatus();
    }, 5000);
    return () => clearInterval(interval);
  }, [qrDataUrl, session.status, refreshQrCheckInStatus]);

  function setStudentStatus(studentId: string, status: AttendanceStatus) {
    setRows((prev) =>
      prev.map((r) => (r.studentId === studentId ? { ...r, status } : r)),
    );
  }

  function markAll(status: AttendanceStatus) {
    setRows((prev) => prev.map((r) => ({ ...r, status })));
  }

  function handleSaveAttendance() {
    setFeedback(null);
    const markedRecords = rows
      .filter((r): r is StudentRowState & { status: AttendanceStatus } =>
        r.status === "present" || r.status === "absent",
      )
      .map((r) => ({ studentId: r.studentId, status: r.status }));

    if (markedRecords.length === 0) {
      setFeedback({
        type: "error",
        message: "Mark at least one student Present or Absent before saving.",
      });
      return;
    }

    startTransition(async () => {
      const res = await saveAttendanceAction({
        sessionId: session.id,
        records: markedRecords,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `Saved attendance for ${res.data.savedCount} student(s).`,
      });
    });
  }

  function handleCloseSession() {
    setFeedback(null);
    startTransition(async () => {
      const res = await closeAttendanceSessionAction(session.id);
      if (!res.ok) {
        setCloseConfirmOpen(false);
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setSession((prev) => ({
        ...prev,
        status: "completed",
        closedAt: res.data.closedAt,
      }));
      setQrDataUrl(null);
      setQrExpiresAt(null);
      setRemainingSeconds(0);
      setCloseConfirmOpen(false);
      setFeedback({
        type: "success",
        message:
          "Session closed as Completed. Official percentages and low-attendance alerts have been updated.",
      });
    });
  }

  async function handleGenerateOrRefreshQr() {
    setQrError(null);
    setIsGeneratingQr(true);
    try {
      const res = await fetch(
        `/api/teacher/attendance/${session.id}/qr`,
        { method: "POST" },
      );
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error ?? "Failed to generate QR code.");
      }
      setQrDataUrl(body.qrDataUrl);
      setQrExpiresAt(body.expiresAt);
      setRemainingSeconds(body.ttlSeconds ?? 90);
    } catch (err) {
      setQrError(
        err instanceof Error ? err.message : "Unable to generate QR code.",
      );
    } finally {
      setIsGeneratingQr(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/teacher/attendance"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "-ml-2 mb-1",
            )}
          >
            <ArrowLeft className="mr-1.5 size-4" />
            Back to Attendance
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">
              {session.subjectCode} — {session.subjectName}
            </h1>
            <StatusBadge status={session.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {session.classCode} ({session.className}) • Date: {session.sessionDate}
            {session.topic ? ` • Topic: ${session.topic}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleSaveAttendance}
            disabled={isPending || rows.length === 0}
          >
            {isPending ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 size-4" />
            )}
            Save Attendance
          </Button>
          {session.status === "open" && (
            <Button
              type="button"
              onClick={() => setCloseConfirmOpen(true)}
              disabled={isPending}
            >
              <Lock className="mr-1.5 size-4" />
              Close Session
            </Button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type === "error" ? "destructive" : "default"}>
          {feedback.type === "error" ? (
            <AlertCircle className="size-4" />
          ) : (
            <CheckCircle2 className="size-4 text-emerald-600" />
          )}
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Manual Marking Roster */}
        <Card className="min-w-0 xl:col-span-2">
          <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Class Roster ({rows.length} enrolled)
              </CardTitle>
              <CardDescription>
                {counts.present} Present • {counts.absent} Absent •{" "}
                {counts.unmarked} Unmarked • {counts.qr} QR Checked-In
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => markAll("present")}
                disabled={rows.length === 0}
              >
                <CheckCheck className="mr-1.5 size-3.5 text-emerald-600" />
                Mark All Present
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => markAll("absent")}
                disabled={rows.length === 0}
              >
                <XCircle className="mr-1.5 size-3.5 text-rose-600" />
                Mark All Absent
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter students in this class..."
              className="max-w-sm"
            />

            {rows.length === 0 ? (
              <EmptyState
                title="No students enrolled in this class"
                description="Assign students to this class in Class Management before marking attendance."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>Student</TableHead>
                      <TableHead>ID</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead className="text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRows.map((row) => (
                      <TableRow key={row.studentId}>
                        <TableCell>
                          <div className="font-medium">{row.fullName}</div>
                          <div className="text-xs text-muted-foreground">
                            {row.email}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {row.studentIdNumber ?? "—"}
                        </TableCell>
                        <TableCell>
                          {row.source ? (
                            <StatusBadge status={row.source} />
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Unmarked
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                row.status === "present" ? "default" : "outline"
                              }
                              className={cn(
                                row.status === "present" &&
                                  "bg-emerald-600 text-white hover:bg-emerald-700",
                              )}
                              onClick={() =>
                                setStudentStatus(row.studentId, "present")
                              }
                            >
                              Present
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                row.status === "absent"
                                  ? "destructive"
                                  : "outline"
                              }
                              onClick={() =>
                                setStudentStatus(row.studentId, "absent")
                              }
                            >
                              Absent
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Phase 5 QR Check-In Card */}
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="size-4 text-primary" />
              QR Self Check-In (90s Expiry)
            </CardTitle>
            <CardDescription>
              Generate a rotating session QR code for enrolled students to scan.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {qrError && (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertDescription>{qrError}</AlertDescription>
              </Alert>
            )}

            {session.status === "completed" ? (
              <Alert>
                <Lock className="size-4" />
                <AlertDescription>
                  This session is closed. QR tokens are disabled, though teachers
                  can still edit and save manual corrections.
                </AlertDescription>
              </Alert>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    className="flex-1"
                    onClick={handleGenerateOrRefreshQr}
                    disabled={isGeneratingQr}
                  >
                    {isGeneratingQr ? (
                      <Loader2 className="mr-1.5 size-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1.5 size-4" />
                    )}
                    {qrDataUrl ? "Refresh QR Token" : "Generate QR Code"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => void refreshQrCheckInStatus()}
                    aria-label="Refresh student check-in status"
                  >
                    <RefreshCw className="size-4" />
                  </Button>
                </div>

                {qrDataUrl && (
                  <div className="flex flex-col items-center rounded-xl border bg-white p-4 text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt="Session QR check-in code"
                      className={cn(
                        "h-56 w-56 rounded-lg border p-1 transition-opacity",
                        remainingSeconds === 0 && "opacity-25",
                      )}
                    />
                    <div className="mt-3 flex items-center gap-1.5 text-sm font-semibold">
                      <Clock className="size-4 text-primary" />
                      {remainingSeconds > 0 ? (
                        <span>Expires in {remainingSeconds}s</span>
                      ) : (
                        <span className="text-rose-600">
                          QR Expired — Click Refresh QR Token
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="space-y-2 rounded-lg border p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Live Check-In Feed ({counts.qr} via QR)
              </p>
              <div className="max-h-56 space-y-1.5 overflow-y-auto">
                {rows.map((r) => (
                  <div
                    key={r.studentId}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="truncate font-medium">{r.fullName}</span>
                    {r.source === "qr" ? (
                      <StatusBadge status="qr" customLabel="Checked In (QR)" />
                    ) : r.status ? (
                      <StatusBadge status={r.status} />
                    ) : (
                      <span className="text-muted-foreground">Pending</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <ConfirmDeleteDialog
        open={closeConfirmOpen}
        onOpenChange={setCloseConfirmOpen}
        title="Close Attendance Session"
        description="Closing marks this session as Completed, revokes active QR tokens, updates student attendance percentages, and triggers <75% notifications."
        confirmLabel="Close Session"
        destructive={false}
        isPending={isPending}
        onConfirm={handleCloseSession}
      />
    </div>
  );
}
