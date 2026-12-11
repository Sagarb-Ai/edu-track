"use client";

import Link from "next/link";
import { CheckCircle2, Clock3, Mail } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { UserRole } from "@/types/attendance";

export function RegistrationSuccess({
  email,
  role,
  onReset,
}: {
  email: string;
  role: UserRole;
  onReset: () => void;
}) {
  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="size-6" />
        </div>
        <CardTitle className="text-xl">Registration submitted</CardTitle>
        <CardDescription>
          Your {role === "teacher" ? "teacher" : "student"} account request has
          been created. Access is granted only after faculty approval.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3 rounded-lg border bg-muted/40 p-4 text-sm">
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 size-4 text-muted-foreground" />
            <div>
              <p className="font-medium text-foreground">Confirmation email</p>
              <p className="text-muted-foreground">{email}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Clock3 className="mt-0.5 size-4 text-muted-foreground" />
            <div>
              <p className="font-medium text-foreground">Status: Pending</p>
              <p className="text-muted-foreground">
                You can sign in now to view your approval status. Protected
                attendance features unlock after approval.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-2">
          <Link href="/login" className={cn(buttonVariants({ size: "lg" }), "w-full")}>
            Go to sign in
          </Link>
          <Button type="button" variant="outline" onClick={onReset}>
            Register another account
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
