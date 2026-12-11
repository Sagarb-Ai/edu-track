"use client";

import { useTransition, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Loader2, UserPlus } from "lucide-react";
import { registerStudentAction } from "@/lib/actions/registration";
import {
  SEMESTER_OPTIONS,
  studentRegistrationSchema,
  type StudentRegistrationInput,
} from "@/lib/validations/registration";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

export function RegisterStudentForm({
  onSuccess,
}: {
  onSuccess: (email: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<StudentRegistrationInput>({
    resolver: zodResolver(studentRegistrationSchema) as never,
    defaultValues: {
      fullName: "",
      studentIdNumber: "",
      email: "",
      department: "",
      classSection: "",
      semester: SEMESTER_OPTIONS[0],
      phone: "",
      password: "",
      confirmPassword: "",
    },
  });

  const semester = useWatch({ control: form.control, name: "semester" });
  const errors = form.formState.errors;

  function handleSubmit(values: StudentRegistrationInput) {
    setFormError(null);
    startTransition(async () => {
      const res = await registerStudentAction(values);
      if (!res.ok) {
        setFormError(res.error);
        if (res.fieldErrors) {
          for (const [field, message] of Object.entries(res.fieldErrors)) {
            form.setError(field as keyof StudentRegistrationInput, {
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="student-fullName">Full Name</Label>
          <Input
            id="student-fullName"
            autoComplete="name"
            placeholder="Alex Rivera"
            {...form.register("fullName")}
          />
          <FieldError message={errors.fullName?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="student-usn">USN / Student ID</Label>
          <Input
            id="student-usn"
            placeholder="CS23045"
            {...form.register("studentIdNumber")}
          />
          <FieldError message={errors.studentIdNumber?.message} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="student-email">Institutional Email</Label>
        <Input
          id="student-email"
          type="email"
          autoComplete="email"
          placeholder="student@edutrack.local"
          {...form.register("email")}
        />
        <FieldError message={errors.email?.message} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="student-department">Department</Label>
          <Input
            id="student-department"
            placeholder="Computer Science"
            {...form.register("department")}
          />
          <FieldError message={errors.department?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="student-section">Class / Section</Label>
          <Input
            id="student-section"
            placeholder="CS-3A"
            {...form.register("classSection")}
          />
          <FieldError message={errors.classSection?.message} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="student-semester">Semester</Label>
          <Select
            value={semester}
            onValueChange={(value) => {
              if (typeof value === "string") {
                form.setValue(
                  "semester",
                  value as StudentRegistrationInput["semester"],
                  { shouldValidate: true },
                );
              }
            }}
          >
            <SelectTrigger id="student-semester" className="w-full">
              <SelectValue>{(value) => value ?? "Select semester"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {SEMESTER_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError message={errors.semester?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="student-phone">Phone</Label>
          <Input
            id="student-phone"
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
          <Label htmlFor="student-password">Password</Label>
          <div className="relative">
            <Input
              id="student-password"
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
          <Label htmlFor="student-confirmPassword">Confirm Password</Label>
          <Input
            id="student-confirmPassword"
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
            Register as Student
          </>
        )}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Student accounts stay pending until a faculty member approves them.
      </p>
    </form>
  );
}
