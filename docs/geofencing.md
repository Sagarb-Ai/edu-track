# Campus-Geofenced QR Attendance

QR attendance check-ins require the student's device to report a fresh GPS fix inside the configured campus boundary of **K S School of Engineering and Management** (`Holiday Village Road, Vajarahalli Village, Mallasandra, off Kanakapura Rd, Mallasandra, Karnataka 560109`).

## How Enforcement Works

1. **Client acquisition (`src/components/student/qr-scanner-client.tsx`)**
   - Before starting the camera or decoding an uploaded QR image, the browser requests a high-accuracy GPS reading (`enableHighAccuracy: true`, `timeout: 15000`, `maximumAge: 30000`).
   - Readings older than **60 seconds** are treated as stale and re-acquired before submission. Verified readings are never cached across check-ins.
   - The client sends only raw `{ payload, location: { latitude, longitude, accuracy } }` to `POST /api/student/attendance/check-in`.

2. **Route validation (`src/app/api/student/attendance/check-in/route.ts`)**
   - `qrCheckInRequestSchema` (strict Zod schema in `src/lib/validations/qr-attendance.ts`) requires `location` and rejects pre-computed client verdicts such as `isInside`, `distanceMeters`, `campusId`, or `studentId`.
   - The route verifies student authentication, parses and hashes the 90-second QR token (`edutrack:v1:<token>`), and calls `public.submit_qr_attendance(...)`.

3. **Authoritative database enforcement (`supabase/migrations/202612100001_campus_geofence.sql`)**
   - `public.submit_qr_attendance(p_token_hash, p_latitude, p_longitude, p_accuracy_meters)` is `SECURITY DEFINER` (`search_path = public`) and granted to `authenticated`.
   - Because students can invoke RPCs directly via PostgREST with a valid QR token, all geofence checks run inside Postgres:
     1. Rejects unauthenticated callers (`UNAUTHENTICATED`) and non-students (`UNAUTHORIZED_ROLE`).
     2. Rejects `null` location values (`LOCATION_REQUIRED`) and `NaN`, `Infinity`, out-of-range coordinates, or non-positive accuracy (`LOCATION_INVALID`).
     3. Finds the nearest active row in `public.campus_geofences` using the great-circle haversine formula (`6371000` m Earth radius). Fails closed with `GEOFENCE_NOT_CONFIGURED` if no active row exists.
     4. Rejects GPS readings whose `p_accuracy_meters > max_accuracy_meters` (`LOCATION_INACCURATE` -> HTTP `422`).
     5. Rejects readings whose haversine distance exceeds `radius_meters` (`OUTSIDE_CAMPUS` with rounded distance in `detail` -> HTTP `403`).
     6. Validates token existence, non-revocation, 90-second expiry, open session status, class enrollment, and duplicate check-in before inserting the `attendance_records` row.

- `public.campus_geofences` has RLS enabled and forced with **no client policies**, preventing students or teachers from reading/modifying geofence boundaries directly from the browser.
- Teacher **manual attendance** remains unaffected and requires no location data.

## Audit Columns & Privacy

Each successful QR check-in stores four nullable audit columns on `public.attendance_records`:
- `check_in_latitude`
- `check_in_longitude`
- `check_in_accuracy_meters`
- `check_in_distance_meters`

The scanner UI informs students before scanning:
> *"Your location is used once to confirm you are on campus and is stored with the attendance record."*

Raw QR tokens and full GPS coordinates are never logged at info/error level by the API route.

## Security Limitations & Future Defence-in-Depth

Browser geolocation is client-reported and can be spoofed on rooted devices or with browser developer tools. This feature stops casual remote check-ins; it is **not** cryptographic proof of physical presence.

The enforceable guarantees are:
- Server-side haversine distance calculation inside the database RPC (blocking direct PostgREST bypasses with off-campus coordinates).
- Maximum GPS accuracy enforcement (`max_accuracy_meters`).
- Stored audit coordinates, accuracy, and distance on each QR `attendance_records` row for post-hoc review.
- All existing QR token, 90-second TTL, revocation, open session, enrollment, and duplicate check-in protections.

For stronger assurance in future iterations, combine geofencing with **campus Wi-Fi / institutional gateway IP allowlisting** (or rotating classroom Bluetooth/beacon checks) as defence-in-depth.

## Updating Campus Coordinates, Radius, or Accuracy

Verify the campus coordinates on Google Maps (right-click the campus -> copy coordinates) before production deployment, and tune `radius_meters` after testing inside campus buildings and at the gate.

Run in the Supabase **SQL Editor**:

```sql
-- Inspect current geofence configuration
select id, name, latitude, longitude, radius_meters, max_accuracy_meters, is_active, updated_at
from public.campus_geofences;

-- Update KSSEM center coordinates, allowed radius (metres), or max GPS accuracy (metres)
update public.campus_geofences
set latitude = 12.859314,
    longitude = 77.542758,
    radius_meters = 300,
    max_accuracy_meters = 150
where name = 'K S School of Engineering and Management';
```

## Verifying the RPC Directly in SQL

To test direct database enforcement (for example, inside a rolled-back transaction in the SQL Editor with a student JWT claim):

```sql
begin;
select set_config('request.jwt.claims', json_build_object('sub', '<student-uuid>', 'role', 'authenticated')::text, true);
select set_config('role', 'authenticated', true);

-- Expect OUTSIDE_CAMPUS (with rounded distance in DETAIL)
select * from public.submit_qr_attendance('nonexistent-hash', 12.900000, 77.542758, 20);

-- Expect LOCATION_INACCURATE
select * from public.submit_qr_attendance('nonexistent-hash', 12.859314, 77.542758, 500);

-- Expect LOCATION_REQUIRED
select * from public.submit_qr_attendance('nonexistent-hash', null, 77.542758, 20);
rollback;
```
