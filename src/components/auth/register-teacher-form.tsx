"use client";

import { useTransition, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  MailWarning,
  UserPlus,
} from "lucide-react";
import { registerTeacherAction } from "@/lib/actions/registration";
import {
  teacherRegistrationSchema,
  type TeacherRegistrationInput,
} from "@/lib/validations/registration";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

export function RegisterTeacherForm({
  inviteToken,
  prefilledEmail,
  department: invitedDepartment,
  onSuccess,
}: {
  inviteToken: string | null;
  prefilledEmail: string | null;
  department: string | null;
  onSuccess: (email: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const hasInvite = Boolean(inviteToken);

  const form = useForm<TeacherRegistrationInput>({
    resolver: zodResolver(teacherRegistrationSchema) as never,
    defaultValues: {
      fullName: "",
      employeeId: "",
      email: prefilledEmail ?? "",
      department: invitedDepartment ?? "",
      phone: "",
      password: "",
      confirmPassword: "",
      inviteToken: inviteToken ?? "",
    },
  });

  const errors = form.formState.errors;

  function handleSubmit(values: TeacherRegistrationInput) {
    setFormError(null);
    startTransition(async () => {
      const res = await registerTeacherAction({
        ...values,
        inviteToken: inviteToken ?? values.inviteToken,
      });
      if (!res.ok) {
        setFormError(res.error);
        if (res.fieldErrors) {
          for (const [field, message] of Object.entries(res.fieldErrors)) {
            form.setError(field as keyof TeacherRegistrationInput, {
              type: "server",
              message,
            });
          }
        }
        return;
      }
      onSuccess(res.data.email);
    });
  }

  if (!hasInvite) {
    return (
      <Alert>
        <MailWarning className="size-4" />
        <AlertTitle>Faculty invitation required</AlertTitle>
        <AlertDescription>
          Teacher accounts cannot be self-created. Ask an approved faculty member
          to send you an invitation, then open the secure link from that email to
          complete registration.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit(handleSubmit)}
      className="space-y-4"
      noValidate
    >
      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertTitle>Registration failed</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <input type="hidden" {...form.register("inviteToken")} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="teacher-fullName">Full Name</Label>
          <Input
            id="teacher-fullName"
            autoComplete="name"
            placeholder="Dr. Jane Doe"
            {...form.register("fullName")}
          />
          <FieldError message={errors.fullName?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="teacher-employeeId">Employee ID</Label>
          <Input
            id="teacher-employeeId"
            placeholder="EMP-1024"
            {...form.register("employeeId")}
          />
          <FieldError message={errors.employeeId?.message} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="teacher-email">Institutional Email</Label>
        <Input
          id="teacher-email"
          type="email"
          autoComplete="email"
          placeholder="teacher@edutrack.local"
          readOnly={Boolean(prefilledEmail)}
          className={prefilledEmail ? "bg-muted" : undefined}
          {...form.register("email")}
        />
        <FieldError message={errors.email?.message} />
        {prefilledEmail && (
          <p className="text-xs text-muted-foreground">
            This invitation is bound to {prefilledEmail}.
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="teacher-department">Department</Label>
          <Input
            id="teacher-department"
            placeholder="Computer Science"
            {...form.register("department")}
          />
          <FieldError message={errors.department?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="teacher-phone">Phone</Label>
          <Input
            id="teacher-phone"
            type="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            {...form.register("phone")}
          />
          <FieldError message={errors.phone?.message} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="teacher-password">Password</Label>
          <div className="relative">
            <Input
              id="teacher-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 10 characters"
              className="pr-10"
              {...form.register("password")}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-0.5 right-1"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </Button>
          </div>
          <FieldError message={errors.password?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="teacher-confirmPassword">Confirm Password</Label>
          <Input
            id="teacher-confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Re-enter password"
            {...form.register("confirmPassword")}
          />
          <FieldError message={errors.confirmPassword?.message} />
        </div>
      </div>

      <Button type="submit" className="w-full" size="lg" disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="mr-2 size-4 animate-spin" />
            Submitting registration...
          </>
        ) : (
          <>
            <UserPlus className="mr-2 size-4" />
            Register as Teacher
          </>
        )}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Teacher access is granted only after approval by an existing faculty
        member.
      </p>
    </form>
  );
}
