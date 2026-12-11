import Link from "next/link";
import { ArrowLeft, Mail, School, UserCircle } from "lucide-react";
import { getStudentDetailAction } from "@/lib/actions/teacher-students";
import { ErrorState } from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "cn";

export default async function TeacherStudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getStudentDetailAction(id);

  if (!result.ok) {
    return (
      <div className="space-y-4">
        <Link
          href="/teacher/students"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <ArrowLeft className="mr-1.5 size-4" />
          Back to Students
        </Link>
        <ErrorState title="Student profile unavailable" message={result.error} />
      </div>
    );
  }

  const student = result.data;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/teacher/students"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <ArrowLeft className="mr-1.5 size-4" />
          Back to Students
        </Link>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UserCircle className="size-7" />
              </div>
              <div>
                <CardTitle className="text-xl">{student.fullName}</CardTitle>
                <CardDescription className="flex items-center gap-1.5">
                  <Mail className="size-3.5" />
                  {student.email}
                </CardDescription>
              </div>
            </div>
            <Badge variant="secondary">Student</Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Student ID</p>
            <p className="mt-1 font-mono text-sm font-semibold">
              {student.studentIdNumber ?? "Not assigned"}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Department</p>
            <p className="mt-1 text-sm font-semibold">
              {student.department ?? "Not assigned"}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Provisioned Date</p>
            <p className="mt-1 text-sm font-semibold">
              {new Date(student.createdAt).toLocaleDateString()}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <School className="size-4 text-primary" />
            Enrolled Classes ({student.classes.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {student.classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              This student is not enrolled in any classes yet.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {student.classes.map((c) => (
                <div key={c.id} className="rounded-lg border p-3">
                  <Badge variant="outline">{c.code}</Badge>
                  <p className="mt-2 font-medium text-foreground">{c.name}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
