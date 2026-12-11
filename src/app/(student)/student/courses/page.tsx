import { BookOpen, School, UserCheck } from "lucide-react";
import { getStudentAcademicOverview } from "@/lib/queries/student-academics";
import { EmptyState } from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function StudentCoursesPage() {
  const overview = await getStudentAcademicOverview();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          My Classes & Subjects
        </h1>
        <p className="text-sm text-muted-foreground">
          Read-only academic enrollment details managed by faculty.
        </p>
      </div>

      {/* Enrolled Classes */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <School className="size-4 text-primary" />
            Enrolled Classes ({overview.classes.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {overview.classes.length === 0 ? (
            <EmptyState
              title="No classes assigned yet"
              description="Contact your instructor to be enrolled in an academic class."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {overview.classes.map((cls) => (
                <div key={cls.id} className="rounded-lg border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="font-mono">
                      {cls.code}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {cls.academicYear}
                    </span>
                  </div>
                  <p className="mt-2 font-semibold text-foreground">{cls.name}</p>
                  <p className="text-xs text-muted-foreground">{cls.semester}</p>
                  {cls.description && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {cls.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Enrolled Subjects */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="size-4 text-primary" />
            Subjects & Faculty ({overview.subjects.length})
          </CardTitle>
          <CardDescription>
            Subjects linked to your enrolled classes
          </CardDescription>
        </CardHeader>
        <CardContent>
          {overview.subjects.length === 0 ? (
            <EmptyState
              title="No subjects assigned yet"
              description="Subjects linked to your enrolled classes will appear here."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {overview.subjects.map((subj) => (
                <div key={subj.id} className="rounded-lg border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary" className="font-mono">
                      {subj.code}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {subj.credits} Credits
                    </span>
                  </div>
                  <h3 className="mt-2 font-semibold text-foreground">
                    {subj.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {subj.className ?? "General"}
                  </p>
                  {subj.description && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {subj.description}
                    </p>
                  )}
                  <div className="mt-3 border-t pt-2.5">
                    <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                      <UserCheck className="size-3.5" />
                      Instructors:
                    </p>
                    {subj.teachers.length === 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Pending faculty assignment
                      </p>
                    ) : (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {subj.teachers.map((t) => (
                          <Badge key={t.id} variant="outline">
                            {t.fullName}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
