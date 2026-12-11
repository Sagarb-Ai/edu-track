import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { dispatchLowAttendanceAlerts } from "@/lib/notifications/low-attendance-service";

function isAuthorizedCronRequest(request: NextRequest): {
  ok: boolean;
  status?: 401 | 500;
  error?: string;
} {
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    return {
      ok: false,
      status: 500,
      error: "CRON_SECRET is not configured on the server.",
    };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) {
    return { ok: false, status: 401, error: "Unauthorized cron invocation." };
  }

  const provided = authHeader.slice(prefix.length);
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expectedSecret, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { ok: false, status: 401, error: "Unauthorized cron invocation." };
  }

  return { ok: true };
}

async function handleCron(request: NextRequest) {
  const authCheck = isAuthorizedCronRequest(request);
  if (!authCheck.ok) {
    return NextResponse.json(
      { error: authCheck.error },
      { status: authCheck.status ?? 401 },
    );
  }

  try {
    const summary = await dispatchLowAttendanceAlerts({ sendEmails: true });
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Scheduled reminder dispatch failed.",
      },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
