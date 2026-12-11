"use client";

import { ErrorState } from "@/components/shared/state-views";

export default function TeacherError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Faculty Portal Error"
      message={error.message || "Unable to load teacher workspace."}
      onRetry={reset}
    />
  );
}
