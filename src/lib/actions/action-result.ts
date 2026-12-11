import { AuthGuardError } from "@/lib/auth/guards";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: string;
      status?: number;
      fieldErrors?: Record<string, string>;
    };

export function toActionError(err: unknown): {
  ok: false;
  error: string;
  status?: number;
} {
  if (err instanceof AuthGuardError) {
    return { ok: false, error: err.message, status: err.status };
  }
  if (err instanceof Error) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "An unexpected server error occurred." };
}
