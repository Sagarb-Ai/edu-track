"use client";

import { ErrorState } from "@/components/shared/state-views";

export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Student Portal Error"
      message={error.message || "Unable to load student workspace."}
      onRetry={reset}
    />
  );
}
