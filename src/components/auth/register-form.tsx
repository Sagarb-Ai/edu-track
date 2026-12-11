"use client";

import { useState } from "react";
import { GraduationCap, ShieldCheck } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RegisterStudentForm } from "./register-student-form";
import { RegisterTeacherForm } from "./register-teacher-form";
import { RegistrationSuccess } from "./registration-success";
import type { UserRole } from "@/types/attendance";

export function RegisterForm({
  inviteToken,
  prefilledEmail,
  invitedDepartment,
}: {
  inviteToken: string | null;
  prefilledEmail: string | null;
  invitedDepartment: string | null;
}) {
  const [roleTab, setRoleTab] = useState<UserRole>(
    inviteToken ? "teacher" : "student",
  );
  const [submitted, setSubmitted] = useState<{
    email: string;
    role: UserRole;
  } | null>(null);

  return (
    <div className="w-full max-w-xl space-y-6">
      <div className="flex items-center justify-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <GraduationCap className="size-6" />
        </div>
        <div>
          <p className="text-lg font-bold tracking-tight">EduTrack</p>
          <p className="text-xs text-muted-foreground">
            Student Attendance Management System
          </p>
        </div>
      </div>

      {submitted ? (
        <RegistrationSuccess
          email={submitted.email}
          role={submitted.role}
          onReset={() => setSubmitted(null)}
        />
      ) : (
        <Card className="shadow-sm">
          <CardHeader className="space-y-2">
            <CardTitle>
              <h1 className="text-2xl font-bold">Create your account</h1>
            </CardTitle>
            <CardDescription>
              Choose your role to begin registration. All accounts are reviewed
              before access is granted.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Tabs
              value={roleTab}
              onValueChange={(value) => {
                if (value === "teacher" || value === "student") {
                  setRoleTab(value);
                }
              }}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="teacher">Teacher Registration</TabsTrigger>
                <TabsTrigger value="student">Student Registration</TabsTrigger>
              </TabsList>
            </Tabs>

            {roleTab === "teacher" ? (
              <RegisterTeacherForm
                inviteToken={inviteToken}
                prefilledEmail={prefilledEmail}
                department={invitedDepartment}
                onSuccess={(email) => setSubmitted({ email, role: "teacher" })}
              />
            ) : (
              <RegisterStudentForm
                onSuccess={(email) => setSubmitted({ email, role: "student" })}
              />
            )}

            <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              <span>
                Your selected role is verified on the server. Protected data is
                inaccessible until an authorized faculty member approves your
                account.
              </span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
