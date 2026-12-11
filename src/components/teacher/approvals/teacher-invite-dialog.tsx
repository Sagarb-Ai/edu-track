"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Copy, Loader2, MailPlus } from "lucide-react";
import {
  createTeacherInviteAction,
  type CreatedTeacherInvite,
} from "@/lib/actions/approvals";
import {
  teacherInviteSchema,
  type TeacherInviteInput,
} from "@/lib/validations/registration";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

export function TeacherInviteDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedTeacherInvite | null>(null);
  const [copied, setCopied] = useState(false);

  const form = useForm<TeacherInviteInput>({
    resolver: zodResolver(teacherInviteSchema) as never,
    defaultValues: { email: "", department: "" },
  });

  const errors = form.formState.errors;

  function reset() {
    form.reset();
    setFormError(null);
    setCreated(null);
    setCopied(false);
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  function handleSubmit(values: TeacherInviteInput) {
    setFormError(null);
    startTransition(async () => {
      const res = await createTeacherInviteAction(values);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setCreated(res.data);
    });
  }

  async function copyLink() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a teacher</DialogTitle>
          <DialogDescription>
            Sends a single-use, email-bound invitation. The invitee still needs
            approval before teacher access is granted.
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="space-y-4">
            <Alert>
              <CheckCircle2 className="size-4 text-emerald-600" />
              <AlertDescription>
                Invitation created.
                {created.emailSent
                  ? " An email with the registration link has been sent."
                  : ` The email could not be sent${created.emailError ? ` (${created.emailError})` : ""}. Share the link below directly.`}
              </AlertDescription>
            </Alert>

            <div className="space-y-1.5">
              <Label htmlFor="invite-url">Invitation link</Label>
              <div className="flex gap-2">
                <Input
                  id="invite-url"
                  readOnly
                  value={created.inviteUrl}
                  className="font-mono text-xs"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button type="button" variant="outline" onClick={copyLink}>
                  {copied ? (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={reset}>
                Invite another
              </Button>
              <Button type="button" onClick={() => handleOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-4"
            noValidate
          >
            {formError && (
              <Alert variant="destructive" role="alert">
                <AlertCircle className="size-4" />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Institutional Email</Label>
              <Input
                id="invite-email"
                type="email"
                autoComplete="email"
                placeholder="teacher@edutrack.local"
                {...form.register("email")}
              />
              <FieldError message={errors.email?.message} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-department">Department</Label>
              <Input
                id="invite-department"
                placeholder="Computer Science"
                {...form.register("department")}
              />
              <FieldError message={errors.department?.message} />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <MailPlus className="mr-1.5 size-4" />
                )}
                Send Invitation
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
