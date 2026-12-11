"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Check,
  Loader2,
  MailPlus,
  UserCheck,
  X,
} from "lucide-react";
import {
  approveStudentRegistrationAction,
  approveTeacherRegistrationAction,
  listRegistrationRequestsAction,
  listTeacherInvitesAction,
  rejectRegistrationAction,
  revokeTeacherInviteAction,
} from "@/lib/actions/approvals";
import type {
  ClassSummary,
  RegistrationRequestSummary,
  TeacherInviteSummary,
} from "@/types/academic";
import { DataTableCard } from "@/components/shared/data-table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  TableCell,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { TeacherInviteDialog } from "./teacher-invite-dialog";

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function inviteStatus(invite: TeacherInviteSummary): {
  label: string;
  variant: "secondary" | "outline" | "destructive";
} {
  if (invite.usedAt) {
    return { label: "Used / revoked", variant: "outline" };
  }
  if (new Date(invite.expiresAt).getTime() <= Date.now()) {
    return { label: "Expired", variant: "destructive" };
  }
  return { label: "Active", variant: "secondary" };
}

export function ApprovalsManager({
  initialRequests,
  initialInvites,
  classes,
}: {
  initialRequests: RegistrationRequestSummary[];
  initialInvites: TeacherInviteSummary[];
  classes: ClassSummary[];
}) {
  const [tab, setTab] = useState<"requests" | "invites">("requests");
  const [requests, setRequests] =
    useState<RegistrationRequestSummary[]>(initialRequests);
  const [invites, setInvites] =
    useState<TeacherInviteSummary[]>(initialInvites);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [approvingStudent, setApprovingStudent] =
    useState<RegistrationRequestSummary | null>(null);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [rejecting, setRejecting] =
    useState<RegistrationRequestSummary | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return requests;
    return requests.filter(
      (request) =>
        request.fullName.toLowerCase().includes(term) ||
        request.email.toLowerCase().includes(term) ||
        (request.employeeId ?? "").toLowerCase().includes(term) ||
        (request.studentIdNumber ?? "").toLowerCase().includes(term),
    );
  }, [requests, search]);

  async function refresh() {
    const [requestsRes, invitesRes] = await Promise.all([
      listRegistrationRequestsAction(),
      listTeacherInvitesAction(),
    ]);
    if (requestsRes.ok) setRequests(requestsRes.data);
    if (invitesRes.ok) setInvites(invitesRes.data);
  }

  function handleApproveTeacher(request: RegistrationRequestSummary) {
    setFeedback(null);
    startTransition(async () => {
      const res = await approveTeacherRegistrationAction({
        requestId: request.id,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `${request.fullName} was approved as a teacher.`,
      });
      await refresh();
    });
  }

  function openApproveStudent(request: RegistrationRequestSummary) {
    setApprovingStudent(request);
    setSelectedClassIds([]);
  }

  function handleApproveStudent(withClasses: boolean) {
    if (!approvingStudent) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await approveStudentRegistrationAction({
        requestId: approvingStudent.id,
        classIds: withClasses ? selectedClassIds : [],
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      const name = approvingStudent.fullName;
      setApprovingStudent(null);
      setFeedback({
        type: "success",
        message: `${name} was approved as a student.`,
      });
      await refresh();
    });
  }

  function openReject(request: RegistrationRequestSummary) {
    setRejecting(request);
    setRejectReason("");
  }

  function handleReject() {
    if (!rejecting) return;
    if (rejectReason.trim().length < 3) {
      setFeedback({
        type: "error",
        message: "Provide a short rejection reason (at least 3 characters).",
      });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await rejectRegistrationAction({
        requestId: rejecting.id,
        reason: rejectReason.trim(),
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      const name = rejecting.fullName;
      setRejecting(null);
      setFeedback({ type: "success", message: `${name}'s request was rejected.` });
      await refresh();
    });
  }

  function handleRevokeInvite(invite: TeacherInviteSummary) {
    setFeedback(null);
    startTransition(async () => {
      const res = await revokeTeacherInviteAction(invite.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `Invitation for ${invite.email} was revoked.`,
      });
      await refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Registration Approvals
          </h1>
          <p className="text-sm text-muted-foreground">
            Review student and teacher registrations, and invite new faculty.
          </p>
        </div>
        <Button onClick={() => setInviteOpen(true)}>
          <MailPlus className="mr-1.5 size-4" />
          Invite Teacher
        </Button>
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

      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === "requests" || value === "invites") setTab(value);
        }}
      >
        <TabsList>
          <TabsTrigger value="requests">
            Pending Requests ({requests.length})
          </TabsTrigger>
          <TabsTrigger value="invites">
            Faculty Invites ({invites.length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === "requests" ? (
        <DataTableCard
          title="Pending Registrations"
          description={`${filteredRequests.length} request(s) awaiting review`}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search name, email, or ID..."
          isLoading={isPending && requests.length === 0}
          isEmpty={filteredRequests.length === 0}
          emptyTitle="No pending registrations"
          emptyDescription="New student and teacher registration requests will appear here for review."
          columns={[
            { key: "applicant", label: "Applicant" },
            { key: "role", label: "Role" },
            { key: "institutionalId", label: "Institutional ID" },
            { key: "department", label: "Department" },
            { key: "requested", label: "Requested" },
            { key: "actions", label: "Actions", className: "text-right" },
          ]}
        >
          {filteredRequests.map((request) => (
            <TableRow key={request.id}>
              <TableCell>
                <div className="font-medium text-foreground">
                  {request.fullName}
                </div>
                <div className="text-xs text-muted-foreground">
                  {request.email}
                </div>
              </TableCell>
              <TableCell>
                <Badge
                  variant={
                    request.requestedRole === "teacher" ? "default" : "secondary"
                  }
                >
                  {request.requestedRole === "teacher" ? "Teacher" : "Student"}
                </Badge>
              </TableCell>
              <TableCell className="font-mono text-xs">
                {request.requestedRole === "teacher"
                  ? request.employeeId ?? "—"
                  : request.studentIdNumber ?? "—"}
              </TableCell>
              <TableCell>{request.department ?? "—"}</TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {formatDate(request.createdAt)}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPending}
                    onClick={() =>
                      request.requestedRole === "teacher"
                        ? handleApproveTeacher(request)
                        : openApproveStudent(request)
                    }
                  >
                    <Check className="mr-1 size-3.5" />
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => openReject(request)}
                  >
                    <X className="mr-1 size-3.5" />
                    Reject
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </DataTableCard>
      ) : (
        <DataTableCard
          title="Faculty Invitations"
          description={`${invites.length} most recent invitation(s)`}
          isLoading={isPending && invites.length === 0}
          isEmpty={invites.length === 0}
          emptyTitle="No invitations yet"
          emptyDescription="Invite a teacher to let them register a faculty account."
          columns={[
            { key: "email", label: "Email" },
            { key: "department", label: "Department" },
            { key: "status", label: "Status" },
            { key: "expires", label: "Expires" },
            { key: "actions", label: "Actions", className: "text-right" },
          ]}
        >
          {invites.map((invite) => {
            const status = inviteStatus(invite);
            const isActive = !invite.usedAt && status.label === "Active";
            return (
              <TableRow key={invite.id}>
                <TableCell className="font-medium">{invite.email}</TableCell>
                <TableCell>{invite.department ?? "—"}</TableCell>
                <TableCell>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatDate(invite.expiresAt)}
                </TableCell>
                <TableCell className="text-right">
                  {isActive ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleRevokeInvite(invite)}
                    >
                      Revoke
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </DataTableCard>
      )}

      {/* Approve Student Dialog */}
      <Dialog
        open={Boolean(approvingStudent)}
        onOpenChange={(open) => !open && setApprovingStudent(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Approve student registration</DialogTitle>
            <DialogDescription>
              Approving {approvingStudent?.fullName} creates their student
              profile. Optionally enroll them in classes now.
            </DialogDescription>
          </DialogHeader>

          {classes.length > 0 ? (
            <div className="space-y-2">
              <Label>Class Enrollments (optional)</Label>
              <div className="grid max-h-44 gap-2 overflow-y-auto rounded-lg border p-3">
                {classes.map((cls) => {
                  const checked = selectedClassIds.includes(cls.id);
                  return (
                    <label
                      key={cls.id}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(isChecked) =>
                          setSelectedClassIds((current) =>
                            isChecked
                              ? [...current, cls.id]
                              : current.filter((id) => id !== cls.id),
                          )
                        }
                      />
                      <span>
                        {cls.code} — {cls.name}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No classes are available yet. The student can be enrolled later
              from Student Management.
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setApprovingStudent(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isPending}
              onClick={() => handleApproveStudent(false)}
            >
              Approve without classes
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={() => handleApproveStudent(true)}
            >
              {isPending ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : (
                <UserCheck className="mr-1.5 size-4" />
              )}
              Approve &amp; Enroll
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog
        open={Boolean(rejecting)}
        onOpenChange={(open) => !open && setRejecting(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject registration</DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting {rejecting?.fullName}. The applicant
              will see this on their status page.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="reject-reason">Reason</Label>
            <Textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="e.g. Unable to verify student ID with the registrar."
              maxLength={400}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejecting(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleReject}
            >
              {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Reject request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TeacherInviteDialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) void refresh();
        }}
      />
    </div>
  );
}
