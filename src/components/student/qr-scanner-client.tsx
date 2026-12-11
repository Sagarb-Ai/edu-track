"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { Html5Qrcode } from "html5-qrcode";
import type { UserProfile } from "@/types/academic";
import type { AcquiredGeolocation } from "@/lib/attendance/geofence";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "cn";

interface CheckInConfirmation {
  recordId: string;
  sessionId: string;
  className: string;
  subjectName: string;
  sessionDate: string;
  checkedInAt: string;
  status: string;
  accuracyMeters: number;
}

interface ScannerError {
  kind: "location" | "camera" | "checkin";
  message: string;
  hint?: string;
  retryTarget?: "camera" | "location";
}

const SCANNER_ELEMENT_ID = "edutrack-qr-reader";
const LOCATION_STALE_MS = 60_000;
const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15_000,
  maximumAge: 30_000,
};

const INSECURE_CONTEXT_ERROR =
  "Camera access requires HTTPS (or localhost). Open this page over HTTPS or use the 'Scan QR Image' option.";

const UNSUPPORTED_BROWSER_ERROR =
  "This browser does not support camera access. Use 'Scan QR Image' or try a modern browser (Chrome/Edge/Safari).";

const LOCATION_INSECURE_CONTEXT_ERROR =
  "Location access requires HTTPS (or localhost in development). Open this page over HTTPS to verify campus location.";

const LOCATION_UNSUPPORTED_ERROR =
  "This browser does not support geolocation. Use a modern browser with location services enabled.";

const KNOWN_CAMERA_ERROR_NAMES = [
  "NotAllowedError",
  "PermissionDeniedError",
  "NotFoundError",
  "DevicesNotFoundError",
  "NotReadableError",
  "TrackStartError",
  "OverconstrainedError",
  "ConstraintNotSatisfiedError",
  "SecurityError",
] as const;

class GeolocationClientError extends Error {
  readonly code:
    | "INSECURE_CONTEXT"
    | "UNSUPPORTED"
    | "PERMISSION_DENIED"
    | "POSITION_UNAVAILABLE"
    | "TIMEOUT"
    | "INVALID_COORDS";

  constructor(
    code: GeolocationClientError["code"],
    message: string,
  ) {
    super(message);
    this.name = "GeolocationClientError";
    this.code = code;
  }
}

function getCurrentPositionAsync(
  options: PositionOptions = GEOLOCATION_OPTIONS,
): Promise<AcquiredGeolocation> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(
        new GeolocationClientError(
          "UNSUPPORTED",
          LOCATION_UNSUPPORTED_ERROR,
        ),
      );
      return;
    }

    if (!window.isSecureContext) {
      reject(
        new GeolocationClientError(
          "INSECURE_CONTEXT",
          LOCATION_INSECURE_CONTEXT_ERROR,
        ),
      );
      return;
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(
        new GeolocationClientError(
          "UNSUPPORTED",
          LOCATION_UNSUPPORTED_ERROR,
        ),
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          !Number.isFinite(accuracy) ||
          accuracy <= 0
        ) {
          reject(
            new GeolocationClientError(
              "INVALID_COORDS",
              "Could not get valid GPS coordinates. Move outdoors and try again.",
            ),
          );
          return;
        }

        resolve({
          latitude,
          longitude,
          accuracy,
          timestamp:
            typeof position.timestamp === "number" && position.timestamp > 0
              ? position.timestamp
              : Date.now(),
        });
      },
      (geoError) => {
        if (geoError.code === geoError.PERMISSION_DENIED) {
          reject(
            new GeolocationClientError(
              "PERMISSION_DENIED",
              "Location permission was denied.",
            ),
          );
          return;
        }
        if (geoError.code === geoError.TIMEOUT) {
          reject(
            new GeolocationClientError(
              "TIMEOUT",
              "Location request timed out.",
            ),
          );
          return;
        }
        reject(
          new GeolocationClientError(
            "POSITION_UNAVAILABLE",
            "Location information is unavailable.",
          ),
        );
      },
      options,
    );
  });
}

function mapLocationError(
  err: unknown,
  retryTarget: "camera" | "location",
): ScannerError {
  if (err instanceof GeolocationClientError) {
    if (err.code === "INSECURE_CONTEXT") {
      return {
        kind: "location",
        message: LOCATION_INSECURE_CONTEXT_ERROR,
        hint: "Open this page via https:// (or http://localhost for local development).",
        retryTarget,
      };
    }

    if (err.code === "UNSUPPORTED") {
      return {
        kind: "location",
        message: LOCATION_UNSUPPORTED_ERROR,
        hint: "Try Chrome, Edge, or Safari with device location services enabled.",
        retryTarget,
      };
    }

    if (err.code === "PERMISSION_DENIED") {
      return {
        kind: "location",
        message:
          "Location permission was denied. Allow location access for this site in your browser settings, then try again.",
        hint: "Browser address bar → Site settings → Location → Allow, then tap Retry Location.",
        retryTarget,
      };
    }

    return {
      kind: "location",
      message: "Could not get your location. Move outdoors and try again.",
      hint: "Ensure device Location / GPS is enabled and retry.",
      retryTarget,
    };
  }

  return {
    kind: "location",
    message: "Could not get your location. Move outdoors and try again.",
    retryTarget,
  };
}

function extractErrorInfo(err: unknown): {
  name: string | null;
  message: string | null;
} {
  if (
    err instanceof Error ||
    (typeof DOMException !== "undefined" && err instanceof DOMException)
  ) {
    return {
      name: err.name || null,
      message: err.message.trim() || null,
    };
  }

  if (typeof err === "string") {
    const trimmed = err.trim();
    const matchedName = KNOWN_CAMERA_ERROR_NAMES.find((errorName) =>
      new RegExp(`\\b${errorName}\\b`, "i").test(trimmed),
    );
    return {
      name: matchedName ?? null,
      message: trimmed || null,
    };
  }

  if (typeof err === "object" && err !== null) {
    const candidate = err as { name?: unknown; message?: unknown };
    const name =
      typeof candidate.name === "string" && candidate.name.trim()
        ? candidate.name.trim()
        : null;
    const message =
      typeof candidate.message === "string" && candidate.message.trim()
        ? candidate.message.trim()
        : null;
    return { name, message };
  }

  return { name: null, message: null };
}

function isRetryableCameraConstraintError(err: unknown): boolean {
  const { name, message } = extractErrorInfo(err);
  const normalizedName = name?.toLowerCase() ?? "";
  if (
    normalizedName === "overconstrainederror" ||
    normalizedName === "constraintnotsatisfiederror" ||
    normalizedName === "notfounderror" ||
    normalizedName === "devicesnotfounderror"
  ) {
    return true;
  }

  const normalizedMessage = message?.toLowerCase() ?? "";
  return (
    normalizedMessage.includes("overconstrained") ||
    normalizedMessage.includes("requested device not found") ||
    normalizedMessage.includes("constraint")
  );
}

function mapCameraStartError(err: unknown): ScannerError {
  const { name, message } = extractErrorInfo(err);
  const normalizedName = name?.toLowerCase() ?? "";
  const normalizedMessage = message?.toLowerCase() ?? "";

  if (
    normalizedName === "securityerror" ||
    normalizedMessage.includes("secure context")
  ) {
    return {
      kind: "camera",
      message: INSECURE_CONTEXT_ERROR,
      hint: "Use https:// or localhost, or tap 'Scan QR Image' below.",
    };
  }

  if (
    normalizedName === "notallowederror" ||
    normalizedName === "permissiondeniederror" ||
    normalizedMessage.includes("permission denied") ||
    normalizedMessage.includes("permission dismissed") ||
    normalizedMessage.includes("not allowed")
  ) {
    return {
      kind: "camera",
      message:
        "Camera permission was denied. Allow camera access for this site in your browser settings, then try again.",
      hint: "Browser address bar → Site settings → Camera → Allow.",
    };
  }

  if (
    normalizedName === "notfounderror" ||
    normalizedName === "devicesnotfounderror" ||
    normalizedMessage.includes("requested device not found") ||
    normalizedMessage.includes("no camera") ||
    normalizedMessage.includes("device not found")
  ) {
    return {
      kind: "camera",
      message:
        "No camera was found on this device. Use 'Scan QR Image' instead.",
      hint: "Connect a camera or upload a photo/screenshot of the QR code.",
    };
  }

  if (
    normalizedName === "notreadableerror" ||
    normalizedName === "trackstarterror" ||
    normalizedMessage.includes("could not start video source") ||
    normalizedMessage.includes("device in use")
  ) {
    return {
      kind: "camera",
      message:
        "Your camera is in use by another app/tab. Close other apps using the camera and try again.",
      hint: "Close other video apps or browser tabs using the camera, then retry.",
    };
  }

  if (
    normalizedName === "overconstrainederror" ||
    normalizedName === "constraintnotsatisfiederror" ||
    normalizedMessage.includes("overconstrained")
  ) {
    return {
      kind: "camera",
      message:
        "The selected camera is not available. Try again or use 'Scan QR Image'.",
    };
  }

  if (normalizedMessage.includes("camera streaming not supported")) {
    return {
      kind: "camera",
      message: UNSUPPORTED_BROWSER_ERROR,
      hint: "Use 'Scan QR Image' below or try Chrome, Edge, or Safari.",
    };
  }

  if (message) {
    return {
      kind: "camera",
      message: `Unable to access camera (${message}). Check browser permissions or use 'Scan QR Image'.`,
      hint: "If camera access stays blocked, use 'Scan QR Image' below.",
    };
  }

  return {
    kind: "camera",
    message:
      "Unable to access camera. Check browser permissions or use 'Scan QR Image'.",
    hint: "Browser address bar → Site settings → Camera → Allow.",
  };
}

function isLocationFresh(reading: AcquiredGeolocation | null): reading is AcquiredGeolocation {
  if (!reading) return false;
  return Date.now() - reading.timestamp <= LOCATION_STALE_MS;
}

export function QrScannerClient({ profile }: { profile: UserProfile }) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const submittingRef = useRef(false);
  const startingRef = useRef(false);
  const unmountedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const locationRef = useRef<AcquiredGeolocation | null>(null);

  const [location, setLocation] = useState<AcquiredGeolocation | null>(null);
  const [isAcquiringLocation, setIsAcquiringLocation] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ScannerError | null>(null);
  const [confirmation, setConfirmation] = useState<CheckInConfirmation | null>(
    null,
  );

  const updateLocation = useCallback((next: AcquiredGeolocation | null) => {
    locationRef.current = next;
    setLocation(next);
  }, []);

  const acquireLocation = useCallback(async (): Promise<AcquiredGeolocation> => {
    setIsAcquiringLocation(true);
    try {
      const reading = await getCurrentPositionAsync(GEOLOCATION_OPTIONS);
      if (!unmountedRef.current) {
        updateLocation(reading);
      }
      return reading;
    } finally {
      if (!unmountedRef.current) {
        setIsAcquiringLocation(false);
      }
    }
  }, [updateLocation]);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) {
      setCameraActive(false);
      return;
    }
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      await instance.clear();
    } catch {
      // Ignore cleanup errors when element already unmounted
    } finally {
      scannerRef.current = null;
      setCameraActive(false);
    }
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      void stopCamera();
    };
  }, [stopCamera]);

  const submitQrPayload = useCallback(
    async (decodedText: string, providedLocation?: AcquiredGeolocation) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setIsSubmitting(true);
      setError(null);

      try {
        await stopCamera();

        let activeLocation = providedLocation ?? locationRef.current;
        if (!isLocationFresh(activeLocation)) {
          try {
            activeLocation = await acquireLocation();
          } catch (locErr) {
            setError(mapLocationError(locErr, "camera"));
            return;
          }
        }

        if (unmountedRef.current) return;

        const res = await fetch("/api/student/attendance/check-in", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payload: decodedText,
            location: {
              latitude: activeLocation.latitude,
              longitude: activeLocation.longitude,
              accuracy: activeLocation.accuracy,
            },
          }),
        });

        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          const errorMessage =
            typeof body.error === "string" && body.error.trim()
              ? body.error
              : "QR attendance check-in could not be verified.";

          if (
            body.code === "OUTSIDE_CAMPUS" ||
            (res.status === 403 && errorMessage.includes("from campus"))
          ) {
            setError({
              kind: "checkin",
              message: errorMessage,
              hint: "Move closer to campus and try again.",
              retryTarget: "camera",
            });
            return;
          }

          if (body.code === "LOCATION_INACCURATE" || res.status === 422) {
            setError({
              kind: "checkin",
              message: errorMessage,
              hint: "Enable precise location, move near a window or outdoors, and retry.",
              retryTarget: "camera",
            });
            return;
          }

          setError({
            kind: "checkin",
            message: errorMessage,
          });
          return;
        }

        setConfirmation({
          ...body.confirmation,
          accuracyMeters: Math.round(activeLocation.accuracy),
        });
      } catch (err) {
        setError({
          kind: "checkin",
          message:
            err instanceof Error
              ? err.message
              : "Unable to submit QR attendance.",
        });
      } finally {
        // Do not cache a verified location across check-ins; re-verify every submission
        updateLocation(null);
        setIsSubmitting(false);
        submittingRef.current = false;
      }
    },
    [acquireLocation, stopCamera, updateLocation],
  );

  async function startCameraScanner() {
    if (typeof window === "undefined") {
      return;
    }

    if (
      startingRef.current ||
      cameraActive ||
      scannerRef.current?.isScanning ||
      isAcquiringLocation
    ) {
      return;
    }

    setError(null);
    setConfirmation(null);

    if (!window.isSecureContext) {
      setError({
        kind: "location",
        message: LOCATION_INSECURE_CONTEXT_ERROR,
        hint: "Use https:// or http://localhost in development.",
        retryTarget: "camera",
      });
      return;
    }

    let acquiredLocation: AcquiredGeolocation;
    try {
      acquiredLocation = await acquireLocation();
    } catch (locErr) {
      setError(mapLocationError(locErr, "camera"));
      return;
    }

    if (unmountedRef.current) return;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError({
        kind: "camera",
        message: UNSUPPORTED_BROWSER_ERROR,
        hint: "Use 'Scan QR Image' below or try Chrome, Edge, or Safari.",
      });
      return;
    }

    const scannerContainer = document.getElementById(SCANNER_ELEMENT_ID);
    if (!scannerContainer) {
      setError({
        kind: "camera",
        message:
          "Scanner view is not ready yet. Reload the page or use 'Scan QR Image'.",
      });
      return;
    }

    startingRef.current = true;
    setIsStartingCamera(true);

    try {
      const { Html5Qrcode: Html5QrcodeClass } = await import("html5-qrcode");
      await stopCamera();

      if (unmountedRef.current) return;

      const scanner = new Html5QrcodeClass(SCANNER_ELEMENT_ID);
      scannerRef.current = scanner;

      const scanConfig = {
        fps: 10,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const size = Math.max(
            60,
            Math.min(240, minEdge, Math.floor(minEdge * 0.72)),
          );
          return { width: size, height: size };
        },
      };
      const onScanSuccess = (decodedText: string) => {
        void submitQrPayload(decodedText);
      };
      const onScanFailure = () => {
        // Per-frame scan misses are expected until a QR enters view
      };

      try {
        await scanner.start(
          { facingMode: "environment" },
          scanConfig,
          onScanSuccess,
          onScanFailure,
        );
      } catch (primaryErr) {
        if (!isRetryableCameraConstraintError(primaryErr)) {
          throw primaryErr;
        }

        try {
          scanner.clear();
        } catch {
          // Ignore clear errors before retrying with fallback constraint
        }

        await scanner.start(
          { facingMode: "user" },
          scanConfig,
          onScanSuccess,
          onScanFailure,
        );
      }

      if (unmountedRef.current) {
        await stopCamera();
        return;
      }

      // Keep the freshly acquired reading for the active scan session
      updateLocation(acquiredLocation);
      setCameraActive(true);
    } catch (err) {
      await stopCamera();
      setCameraActive(false);
      setError(mapCameraStartError(err));
    } finally {
      startingRef.current = false;
      setIsStartingCamera(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setConfirmation(null);

    try {
      await stopCamera();

      let acquiredLocation: AcquiredGeolocation;
      try {
        acquiredLocation = await acquireLocation();
      } catch (locErr) {
        setError(mapLocationError(locErr, "location"));
        return;
      }

      if (unmountedRef.current) return;

      const { Html5Qrcode: Html5QrcodeClass } = await import("html5-qrcode");
      const scanner = new Html5QrcodeClass(SCANNER_ELEMENT_ID);
      scannerRef.current = scanner;
      const decodedText = await scanner.scanFile(file, true);
      await submitQrPayload(decodedText, acquiredLocation);
    } catch {
      await stopCamera();
      updateLocation(null);
      setError({
        kind: "camera",
        message: "Could not decode a valid EduTrack QR code from that image.",
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleRetryLocationOnly() {
    setError(null);
    try {
      await acquireLocation();
    } catch (locErr) {
      setError(mapLocationError(locErr, "location"));
    }
  }

  const busy = isSubmitting || isStartingCamera || isAcquiringLocation;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">QR Attendance Check-In</h1>
        <p className="text-sm text-muted-foreground">
          Attendance can only be marked while you are on the K S School of
          Engineering and Management campus.
        </p>
      </div>

      {/* Verified Authenticated Identity Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4 text-emerald-600" />
            Verified Student Identity
          </CardTitle>
          <CardDescription>
            Check-ins are bound strictly to your authenticated account on the server.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Name: </span>
            <span className="font-semibold">{profile.fullName}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Student ID: </span>
            <Badge variant="outline" className="font-mono">
              {profile.studentIdNumber ?? "Unassigned"}
            </Badge>
          </div>
          <div>
            <span className="text-muted-foreground">Email: </span>
            <span className="font-medium">{profile.email}</span>
          </div>
        </CardContent>
      </Card>

      {confirmation && (
        <Alert className="border-emerald-300 bg-emerald-50 text-emerald-950">
          <CheckCircle2 className="size-4 text-emerald-600" />
          <AlertTitle>Attendance Confirmed — Present</AlertTitle>
          <AlertDescription className="mt-2 space-y-2">
            <p>
              Recorded <strong>Present</strong> for{" "}
              <strong>{confirmation.subjectName}</strong> ({confirmation.className})
              on {confirmation.sessionDate}.
            </p>
            <p className="text-xs font-medium text-emerald-900">
              Campus location confirmed (±{confirmation.accuracyMeters} m).
            </p>
            <p className="text-xs text-emerald-800">
              Checked in at {new Date(confirmation.checkedInAt).toLocaleTimeString()}
            </p>
            <div className="pt-1">
              <Link
                href="/student/attendance"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                View My Attendance
              </Link>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>
            {error.kind === "location"
              ? "Campus Location Required"
              : "Check-In Rejected"}
          </AlertTitle>
          <AlertDescription className="space-y-2">
            <p className="mb-0">{error.message}</p>
            {error.hint && (
              <p className="mb-0 text-xs font-medium">
                How to fix: {error.hint}
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {(error.kind === "location" || error.retryTarget) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-foreground"
                  onClick={() => {
                    if (error.retryTarget === "camera") {
                      void startCameraScanner();
                    } else {
                      void handleRetryLocationOnly();
                    }
                  }}
                  disabled={busy}
                >
                  <RefreshCw className="mr-1.5 size-3.5" />
                  Retry Location
                </Button>
              )}
              {error.kind !== "location" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-foreground"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                >
                  <Upload className="mr-1.5 size-3.5" />
                  Scan QR Image
                </Button>
              )}
            </div>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <QrCode className="size-4 text-primary" />
            Scanner
          </CardTitle>
          <CardDescription>
            Verify your campus location, then point your camera at the 90-second
            session QR code displayed by your teacher.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0 text-primary" />
            <span>
              Your location is used once to confirm you are on campus and is
              stored with the attendance record.
            </span>
            {location && !isAcquiringLocation && (
              <Badge variant="outline" className="ml-auto font-mono text-[11px]">
                GPS ready (±{Math.round(location.accuracy)} m)
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {!cameraActive ? (
              <Button
                type="button"
                variant={error ? "outline" : "default"}
                onClick={startCameraScanner}
                disabled={busy}
              >
                {isAcquiringLocation || isStartingCamera ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Camera className="mr-1.5 size-4" />
                )}
                {isAcquiringLocation
                  ? "Verifying campus location…"
                  : isStartingCamera
                    ? "Starting Camera..."
                    : "Open Camera Scanner"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => void stopCamera()}
              >
                <CameraOff className="mr-1.5 size-4" />
                Stop Camera
              </Button>
            )}

            <label
              className={cn(
                buttonVariants({ variant: error ? "default" : "outline" }),
                "cursor-pointer",
                busy && "pointer-events-none opacity-50",
              )}
            >
              <Upload className="mr-1.5 size-4" />
              Scan QR Image
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handleFileUpload}
                disabled={busy}
              />
            </label>
          </div>

          {isAcquiringLocation && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Verifying campus location…
            </div>
          )}

          {isSubmitting && !isAcquiringLocation && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Verifying QR token and recording attendance...
            </div>
          )}

          <div
            id={SCANNER_ELEMENT_ID}
            className="mx-auto min-h-64 w-full max-w-md overflow-hidden rounded-xl border bg-muted/30"
          />
          <p className="text-center text-xs text-muted-foreground">
            If camera doesn&apos;t work, upload a QR image instead.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
