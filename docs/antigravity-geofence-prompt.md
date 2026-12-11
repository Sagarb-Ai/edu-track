# Prompt for Antigravity — Campus-Geofenced QR Attendance

Copy everything below into Antigravity.

---

You are working in an existing **Student Attendance Management System** repository. Implement **server-enforced campus geofencing** for QR attendance so that a student can mark attendance **only when their device is physically inside the campus** of **K S School of Engineering and Management**. Do not break existing login, dashboards, manual attendance, database schema, or RLS.

## Campus location (source of truth)

- **Name:** K S School of Engineering and Management
- **Address:** Holiday Village Road, Vajarahalli Village, Mallasandra, off Kanakapura Rd, Mallasandra, Karnataka 560109
- **Center:** latitude `12.859314`, longitude `77.542758`
- **Allowed radius:** `300` metres (tunable in DB)
- **Max acceptable GPS accuracy:** `150` metres (tunable in DB)

The coordinates above come from public listings. Verify them on Google Maps (right-click the campus → copy coordinates) before deploying and update the seed if they are off. The radius must comfortably cover the campus buildings but not neighbouring roads/land; tune it after testing inside and at the gate.

## Stack and current behaviour (verify before coding)

- Next.js 16 App Router (`src/proxy.ts`, not `middleware.ts`; Promise `searchParams`), React 19, TypeScript, Tailwind, shadcn-style UI on Base UI, Supabase Postgres + Auth via `@supabase/ssr`, Zod. Vitest for unit tests, Playwright for E2E.
- Read the relevant guides in `node_modules/next/dist/docs/` before touching route handlers.
- Current QR flow:
  - Teacher route `src/app/api/teacher/attendance/[sessionId]/qr/route.ts` issues a 90-second token (`src/lib/attendance/qr-token.ts`, payload `edutrack:v1:<token>`).
  - Student scanner `src/components/student/qr-scanner-client.tsx` POSTs `{ payload }` to `src/app/api/student/attendance/check-in/route.ts`.
  - The route hashes the token and calls the Postgres RPC `public.submit_qr_attendance(p_token_hash)` defined in `supabase/migrations/202612010004_qr_attendance.sql`.
  - **There is no location data anywhere in the flow today.**
- `submit_qr_attendance` is `SECURITY DEFINER` and granted to `authenticated`, so a student can call it directly through PostgREST with the QR token. Therefore **the geofence MUST be enforced inside the RPC**, not only in the Next.js route.
- Latest migration is `202612070002_migration_corrections.sql`; add a new migration after it. Use `public.set_updated_at()` for updated_at triggers.

## Non-negotiable security rules

1. **The server decides.** The client may send raw coordinates only. It must never send `isInside`, `distanceMeters`, `campusId`, or any pre-computed verdict; the strict Zod schema must reject such fields.
2. **Enforce in the database RPC (authoritative) and pre-check in the route for UX.** A direct RPC call with off-campus coordinates must still be rejected.
3. **No coordinates in the QR payload.** Keep the token format and 90-second TTL unchanged.
4. **Fail closed.** Missing, stale, or unusable location means rejection — never fall back to allowing check-in.
5. Preserve every existing check: authenticated student, token exists/not revoked/not expired, session open, enrollment, duplicate check-in.
6. Never log the raw QR token or full coordinates at info level. Keep the service-role key server-only.
7. Teacher manual marking must continue to work with no location requirement.

## Database changes — `supabase/migrations/202612100001_campus_geofence.sql`

- Create `public.campus_geofences`:
  - `id uuid primary key default gen_random_uuid()`
  - `name text not null`
  - `latitude double precision not null check (latitude between -90 and 90)`
  - `longitude double precision not null check (longitude between -180 and 180)`
  - `radius_meters integer not null default 300 check (radius_meters > 0)`
  - `max_accuracy_meters integer not null default 150 check (max_accuracy_meters > 0)`
  - `is_active boolean not null default true`
  - `created_at`, `updated_at` (trigger `public.set_updated_at()`)
- Seed exactly one active row for KSSEM using the coordinates above. Make the seed idempotent.
- Enable **and force** RLS. No client insert/update/delete policies. The RPC reads the table as its owner; do not expose a write path to the browser.
- Add nullable audit columns to `public.attendance_records`:
  - `check_in_latitude double precision`
  - `check_in_longitude double precision`
  - `check_in_accuracy_meters double precision`
  - `check_in_distance_meters double precision`
- Replace the RPC. Because the signature changes, **drop the old function first** to avoid an overload:
  - `drop function if exists public.submit_qr_attendance(text);`
  - New signature: `public.submit_qr_attendance(p_token_hash text, p_latitude double precision, p_longitude double precision, p_accuracy_meters double precision)`, `SECURITY DEFINER`, `set search_path = public`.
  - Keep the existing return columns and error codes.
  - New validation order, after the existing auth/role checks:
    - Any location argument null → `raise exception 'LOCATION_REQUIRED'`.
    - Latitude/longitude out of range, or accuracy `<= 0` → `LOCATION_INVALID`.
    - Accuracy greater than the nearest active campus’s `max_accuracy_meters` → `LOCATION_INACCURATE`.
    - Compute the great-circle (haversine) distance to the nearest active campus. If `distance > radius_meters` → `raise exception 'OUTSIDE_CAMPUS' using detail = round(distance)::text;` (PostgREST returns this as `error.details`, which the route uses for the message).
    - If no active campus row exists → `GEOFENCE_NOT_CONFIGURED` (fail closed).
  - Keep token lookup, revocation, expiry, session status, enrollment, duplicate handling, and the insert exactly as they are, plus the four audit coordinate/distance values.
  - Re-apply `revoke all ... from public; grant execute ... to authenticated;`
  - After the migration, `notify pgrst, 'reload schema';`

## Server code

- `src/lib/attendance/geofence.ts`
  - `haversineDistanceMeters(a, b)` and a small `formatDistanceMeters()` helper (e.g. `"850 m"`, `"2.4 km"`).
  - Shared types for a location payload.
  - Pure functions only, so they are unit-testable.
- `src/lib/validations/qr-attendance.ts`
  - Extend `qrCheckInRequestSchema` with a **required** `location` object:
    ```ts
    location: z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().positive().max(100_000),
    }).strict()
    ```
  - Keep the outer object `.strict()` so `studentId`, `isInside`, `distanceMeters`, etc. are still rejected.
- `src/app/api/student/attendance/check-in/route.ts`
  - Parse the new body, then call the RPC with `p_token_hash`, `p_latitude`, `p_longitude`, `p_accuracy_meters`.
  - Map the new errors:
    - `LOCATION_REQUIRED`, `LOCATION_INVALID` → 400 with an actionable message.
    - `LOCATION_INACCURATE` → 422: “Your GPS accuracy is too low. Enable precise location, move near a window or outdoors, and try again.”
    - `OUTSIDE_CAMPUS` → 403: “You are approximately {distance} from campus. Attendance can only be marked on campus.” Read the distance from `error.details`.
    - `GEOFENCE_NOT_CONFIGURED` → 503: “Campus geofence is not configured. Contact your administrator.”
  - Never echo raw database errors or stack traces.
- `src/types/database.ts`
  - Add `campus_geofences` Row/Insert/Update types, the new `attendance_records` columns, and the new RPC args.

## Client code — `src/components/student/qr-scanner-client.tsx`

- Add a location state: `{ latitude, longitude, accuracy, timestamp } | null`.
- Create a promisified `getCurrentPosition` helper using `{ enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }`.
- Acquire location **before** starting the camera and **before** decoding an uploaded image. Show “Verifying campus location…” while it runs.
- Treat a reading older than **60 seconds** as stale at submit time and re-acquire.
- Handle failures explicitly with retry buttons:
  - Permission denied → instructions for browser site settings.
  - Timeout / position unavailable → “Could not get your location. Move outdoors and try again.”
  - `!window.isSecureContext` → geolocation requires HTTPS; explain it (localhost is fine in dev).
  - Browser without geolocation support → clear message.
- POST `{ payload, location: { latitude, longitude, accuracy } }`.
- On `OUTSIDE_CAMPUS`, keep the camera stopped and show the returned distance plus “Move closer to campus and try again.”
- On success, show “Campus location confirmed (±X m).” alongside the existing confirmation.
- Do **not** cache a verified location across check-ins; re-verify every submission.
- Add privacy copy: “Your location is used once to confirm you are on campus and is stored with the attendance record.”
- Preserve all existing camera/upload error handling, refs, and UI primitives (Base UI `Button` has no `asChild`; use `buttonVariants`).

## UX copy

- Before scanning: “Attendance can only be marked while you are on the K S School of Engineering and Management campus.”
- Verified: “Campus location confirmed (±X m).”
- Rejected: “You are approximately X m from campus. Move closer and try again.”

## Tests

- Unit tests (`tests/attendance/geofence.test.ts`): haversine zero distance, a point just inside the radius, a point just outside, and a known real-world pair; `formatDistanceMeters` output.
- Schema tests: accepts a valid payload; rejects missing/invalid location; rejects unknown fields such as `isInside` and `studentId`.
- Route tests: update `tests/attendance/qr-checkin.test.ts`. Every existing POST body now needs `location`; assert the RPC is called with all four arguments. Add inside → 200, `OUTSIDE_CAMPUS` detail → 403 with distance, `LOCATION_INACCURATE` → 422, missing location → 400.
- Update `tests/migrations/migrations.test.ts` for the new migration file and table.
- Optional Playwright: `context.grantPermissions(["geolocation"])` + `context.setGeolocation(...)` for an on-campus and an off-campus run.
- All existing tests must still pass.

## Docs

- `docs/supabase-setup.md`: migration count/tables updated, mention the seeded campus row and how to change center/radius with SQL.
- `docs/deployment-checklist.md`: HTTPS is mandatory for geolocation; verify coordinates; smoke-test inside and outside campus; confirm direct RPC calls are rejected.
- New `docs/geofencing.md`: how enforcement works, audit columns, privacy, honest spoofing limitations, and the SQL to update the campus location or radius.
- README: add a “Campus-geofenced QR attendance” feature bullet.

## Security note to document

Browser geolocation is client-reported and can be spoofed on rooted devices or with developer tools. This feature stops casual remote check-ins; it is **not** cryptographic proof of presence. The enforceable parts are: server-side distance computation inside the RPC, accuracy limits, stored audit coordinates/distance, and the existing token/session/enrollment/duplicate checks. Mention campus Wi-Fi or IP checks as possible future defence-in-depth.

## Acceptance criteria

- An on-campus student with good GPS accuracy can check in; coordinates, accuracy, and distance are stored.
- An off-campus student is rejected with 403 and a distance message; **no attendance record is written**.
- Missing or poor-accuracy location is rejected with an actionable message; no record is written.
- Calling `submit_qr_attendance` directly with off-campus coordinates is rejected by the database.
- Existing QR generation, manual attendance, dashboards, and RLS behaviour are unchanged.
- `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` all pass.

## Implementation sequence

1. Migration + `src/types/database.ts`.
2. `src/lib/attendance/geofence.ts` + validation schema.
3. Verify the RPC (inside/outside/accuracy/direct call) in SQL.
4. Check-in route + error mapping.
5. Scanner client geolocation flow.
6. Tests.
7. Docs.
