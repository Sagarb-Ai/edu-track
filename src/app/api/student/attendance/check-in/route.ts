import { NextResponse } from "next/server";
import { AuthGuardError, requireStudentGuard } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatDistanceMeters } from "@/lib/attendance/geofence";
import { hashQrToken, parseQrPayload } from "@/lib/attendance/qr-token";
import { qrCheckInRequestSchema } from "@/lib/validations/qr-attendance";

interface MappedRpcError {
  status: number;
  message: string;
  code?: string;
}

function mapQrRpcError(
  message: string,
  details?: string | null,
): MappedRpcError {
  if (message.includes("UNAUTHENTICATED")) {
    return { status: 401, message: "Authentication required to check in." };
  }
  if (message.includes("UNAUTHORIZED_ROLE")) {
    return { status: 403, message: "Only students may submit QR attendance." };
  }
  if (message.includes("LOCATION_REQUIRED")) {
    return {
      status: 400,
      code: "LOCATION_REQUIRED",
      message:
        "Location is required to mark QR attendance. Enable location access and try again.",
    };
  }
  if (message.includes("LOCATION_INVALID")) {
    return {
      status: 400,
      code: "LOCATION_INVALID",
      message:
        "Received invalid GPS coordinates. Refresh your location and try again.",
    };
  }
  if (message.includes("LOCATION_INACCURATE")) {
    return {
      status: 422,
      code: "LOCATION_INACCURATE",
      message:
        "Your GPS accuracy is too low. Enable precise location, move near a window or outdoors, and try again.",
    };
  }
  if (message.includes("OUTSIDE_CAMPUS")) {
    const parsedMeters =
      typeof details === "string" && details.trim().length > 0
        ? Number(details.trim())
        : Number.NaN;
    const distanceText =
      Number.isFinite(parsedMeters) && parsedMeters >= 0
        ? formatDistanceMeters(parsedMeters)
        : null;

    return {
      status: 403,
      code: "OUTSIDE_CAMPUS",
      message: distanceText
        ? `You are approximately ${distanceText} from campus. Attendance can only be marked on campus.`
        : "You appear to be outside the campus boundary. Attendance can only be marked on campus.",
    };
  }
  if (message.includes("GEOFENCE_NOT_CONFIGURED")) {
    return {
      status: 503,
      code: "GEOFENCE_NOT_CONFIGURED",
      message:
        "Campus geofence is not configured. Contact your administrator.",
    };
  }
  if (message.includes("NOT_ENROLLED")) {
    return {
      status: 403,
      message: "You are not enrolled in the class for this session.",
    };
  }
  if (message.includes("DUPLICATE_CHECKIN")) {
    return {
      status: 409,
      message: "Attendance has already been recorded for this session.",
    };
  }
  if (message.includes("TOKEN_EXPIRED")) {
    return {
      status: 410,
      message: "This QR code has expired. Ask your teacher to refresh it.",
    };
  }
  if (message.includes("TOKEN_REVOKED")) {
    return {
      status: 410,
      message: "This QR code has been replaced or revoked.",
    };
  }
  if (message.includes("SESSION_CLOSED")) {
    return {
      status: 410,
      message: "This attendance session is closed.",
    };
  }
  if (message.includes("INVALID_TOKEN")) {
    return { status: 400, message: "Invalid QR attendance token." };
  }
  return { status: 400, message: "Unable to process QR check-in." };
}

export async function POST(request: Request) {
  try {
    await requireStudentGuard();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    // Strict schema rejects missing location or client-supplied verdicts such as isInside/studentId
    const parsed = qrCheckInRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid QR check-in request.",
        },
        { status: 400 },
      );
    }

    const rawToken = parseQrPayload(parsed.data.payload);
    if (!rawToken) {
      return NextResponse.json(
        { error: "Unrecognized QR attendance code format." },
        { status: 400 },
      );
    }

    const tokenHash = hashQrToken(rawToken);
    const { latitude, longitude, accuracy } = parsed.data.location;
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase.rpc("submit_qr_attendance", {
      p_token_hash: tokenHash,
      p_latitude: latitude,
      p_longitude: longitude,
      p_accuracy_meters: accuracy,
    });

    if (error) {
      const mapped = mapQrRpcError(error.message, error.details);
      return NextResponse.json(
        mapped.code
          ? { error: mapped.message, code: mapped.code }
          : { error: mapped.message },
        { status: mapped.status },
      );
    }

    const confirmation = Array.isArray(data) ? data[0] : data;
    if (!confirmation) {
      return NextResponse.json(
        { error: "Check-in could not be confirmed." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      confirmation: {
        recordId: confirmation.record_id,
        sessionId: confirmation.session_id,
        className: confirmation.class_name,
        subjectName: confirmation.subject_name,
        sessionDate: confirmation.session_date,
        checkedInAt: confirmation.checked_in_at,
        status: confirmation.status,
      },
    });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "QR check-in service encountered an unexpected error." },
      { status: 500 },
    );
  }
}
