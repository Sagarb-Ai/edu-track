import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSessionMarkingSheetAction } from "@/lib/actions/teacher-attendance";
import { SessionMarkingClient } from "@/components/teacher/attendance/session-marking-client";
import { ErrorState } from "@/components/shared/state-views";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";

export default async function TeacherAttendanceSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const result = await getSessionMarkingSheetAction(sessionId);

  if (!result.ok) {
    return (
      <div className="space-y-4">
        <Link
          href="/teacher/attendance"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <ArrowLeft className="mr-1.5 size-4" />
          Back to Attendance
        </Link>
        <ErrorState title="Session unavailable" message={result.error} />
      </div>
    );
  }

  return <SessionMarkingClient initialSheet={result.data} />;
}
