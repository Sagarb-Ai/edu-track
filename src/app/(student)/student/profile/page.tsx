import { Lock, Mail, UserCircle } from "lucide-react";
import { getStudentAcademicOverview } from "@/lib/queries/student-academics";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function StudentProfilePage() {
  const { profile, classes } = await getStudentAcademicOverview();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Profile</h1>
        <p className="text-sm text-muted-foreground">
          Read-only institutional identity and enrollment summary.
        </p>
      </div>

      <Alert>
        <Lock className="size-4" />
        <AlertDescription>
          Student profiles are read-only. Contact your teacher or academic
          administrator if any detail requires correction.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UserCircle className="size-7" />
              </div>
              <div>
                <CardTitle className="text-xl">{profile.fullName}</CardTitle>
                <CardDescription className="flex items-center gap-1.5">
                  <Mail className="size-3.5" />
                  {profile.email}
                </CardDescription>
              </div>
            </div>
            <Badge variant="secondary" className="capitalize">
              {profile.role}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border p-3.5">
            <p className="text-xs text-muted-foreground">Student ID</p>
            <p className="mt-1 font-mono text-sm font-semibold">
              {profile.studentIdNumber ?? "Not assigned"}
            </p>
          </div>
          <div className="rounded-lg border p-3.5">
            <p className="text-xs text-muted-foreground">Department</p>
            <p className="mt-1 text-sm font-semibold">
              {profile.department ?? "Not assigned"}
            </p>
          </div>
          <div className="rounded-lg border p-3.5">
            <p className="text-xs text-muted-foreground">Enrolled Classes</p>
            <p className="mt-1 text-sm font-semibold">{classes.length}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
