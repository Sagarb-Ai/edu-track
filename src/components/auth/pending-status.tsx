"use client";

import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock3,
  LogOut,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { RegistrationRequestSummary } from "@/types/academic";

export function PendingStatus({
  request,
}: {
  request: RegistrationRequestSummary;
}) {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

  const isRejected = request.status === "rejected";
  const roleLabel =
    request.requestedRole === "teacher" ? "Teacher" : "Student";

  function refresh() {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 800);
  }

  return (
    <Card className="w-full max-w-lg shadow-sm">
      <CardHeader className="space-y-2">
        <div className="flex items-center justify-between">
          <div
            className={
              isRejected
                ? "flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive"
                : "flex size-11 items-center justify-center rounded-full bg-amber-100 text-amber-600"
            }
          >
            {isRejected ? (
              <XCircle className="size-6" />
            ) : (
              <Clock3 className="size-6" />
            )}
          </div>
          <Badge variant={isRejected ? "destructive" : "secondary"}>
            {isRejected ? "Rejected" : "Pending approval"}
          </Badge>
        </div>
        <CardTitle className="text-xl">
          {isRejected
            ? "Your registration was not approved"
            : "Your registration is under review"}
        </CardTitle>
        <CardDescription>
          {isRejected
            ? "An approver reviewed your request and it was not approved."
            : `A faculty member must approve your ${roleLabel.toLowerCase()} account before you can access the portal.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3 rounded-lg border bg-muted/40 p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Full name</span>
            <span className="font-medium text-foreground">
              {request.fullName}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Email</span>
            <span className="font-medium text-foreground">{request.email}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Requested role</span>
            <span className="font-medium text-foreground">{roleLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Institutional ID</span>
            <span className="font-mono text-xs font-medium text-foreground">
              {request.requestedRole === "teacher"
                ? request.employeeId ?? "—"
                : request.studentIdNumber ?? "—"}
            </span>
          </div>
        </div>

        {isRejected && request.rejectionReason && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div>
              <p className="font-medium text-foreground">Reason</p>
              <p className="text-muted-foreground">{request.rejectionReason}</p>
            </div>
          </div>
        )}

        {!isRejected && (
          <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>
              You can sign in at any time to check this status. Attendance and
              dashboard features remain locked until approval.
            </span>
          </div>
        )}

        <div className="grid gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshCw
              className={refreshing ? "mr-2 size-4 animate-spin" : "mr-2 size-4"}
            />
            {refreshing ? "Refreshing..." : "Refresh status"}
          </Button>
          <form action="/auth/logout" method="POST">
            <Button type="submit" variant="ghost" className="w-full">
              <LogOut className="mr-2 size-4" />
              Sign out
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
