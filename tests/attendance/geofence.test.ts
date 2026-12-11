import { describe, expect, it } from "vitest";
import {
  KSSEM_CAMPUS,
  formatDistanceMeters,
  haversineDistanceMeters,
} from "@/lib/attendance/geofence";
import { qrCheckInRequestSchema } from "@/lib/validations/qr-attendance";

describe("Campus Geofence Utilities & Validation", () => {
  describe("haversineDistanceMeters", () => {
    it("returns 0 for identical coordinates", () => {
      const distance = haversineDistanceMeters(
        { latitude: KSSEM_CAMPUS.latitude, longitude: KSSEM_CAMPUS.longitude },
        { latitude: KSSEM_CAMPUS.latitude, longitude: KSSEM_CAMPUS.longitude },
      );
      expect(distance).toBe(0);
    });

    it("identifies a point just inside the 300 m campus radius", () => {
      // ~250 m north of KSSEM center
      const insidePoint = {
        latitude: 12.86156,
        longitude: KSSEM_CAMPUS.longitude,
      };
      const distance = haversineDistanceMeters(KSSEM_CAMPUS, insidePoint);
      expect(distance).toBeGreaterThan(200);
      expect(distance).toBeLessThan(KSSEM_CAMPUS.radiusMeters);
    });

    it("identifies a point just outside the 300 m campus radius", () => {
      // ~350 m north of KSSEM center
      const outsidePoint = {
        latitude: 12.86246,
        longitude: KSSEM_CAMPUS.longitude,
      };
      const distance = haversineDistanceMeters(KSSEM_CAMPUS, outsidePoint);
      expect(distance).toBeGreaterThan(KSSEM_CAMPUS.radiusMeters);
      expect(distance).toBeLessThan(400);
    });

    it("matches a known real-world geodesic distance (KSSEM to Vidhana Soudha, Bengaluru)", () => {
      const vidhanaSoudha = { latitude: 12.979693, longitude: 77.590656 };
      const distance = haversineDistanceMeters(KSSEM_CAMPUS, vidhanaSoudha);
      // Great-circle distance is ~14.35 km
      expect(distance).toBeGreaterThan(14_000);
      expect(distance).toBeLessThan(14_700);
    });
  });

  describe("formatDistanceMeters", () => {
    it("formats distances under 1 km in metres and >= 1 km in kilometres", () => {
      expect(formatDistanceMeters(0)).toBe("0 m");
      expect(formatDistanceMeters(-12)).toBe("0 m");
      expect(formatDistanceMeters(850)).toBe("850 m");
      expect(formatDistanceMeters(999.4)).toBe("999 m");
      expect(formatDistanceMeters(999.6)).toBe("1.0 km");
      expect(formatDistanceMeters(1000)).toBe("1.0 km");
      expect(formatDistanceMeters(2400)).toBe("2.4 km");
    });
  });

  describe("qrCheckInRequestSchema", () => {
    const validBody = {
      payload: "edutrack:v1:abcdefghijklmnopqrstuvwxyz123456",
      location: {
        latitude: KSSEM_CAMPUS.latitude,
        longitude: KSSEM_CAMPUS.longitude,
        accuracy: 25,
      },
    };

    it("accepts a valid payload with raw GPS coordinates and accuracy", () => {
      const parsed = qrCheckInRequestSchema.safeParse(validBody);
      expect(parsed.success).toBe(true);
    });

    it("rejects requests missing location or containing invalid coordinates/accuracy", () => {
      expect(
        qrCheckInRequestSchema.safeParse({ payload: validBody.payload }).success,
      ).toBe(false);

      expect(
        qrCheckInRequestSchema.safeParse({
          ...validBody,
          location: { latitude: 95, longitude: 77.54, accuracy: 20 },
        }).success,
      ).toBe(false);

      expect(
        qrCheckInRequestSchema.safeParse({
          ...validBody,
          location: { latitude: 12.85, longitude: -181, accuracy: 20 },
        }).success,
      ).toBe(false);

      expect(
        qrCheckInRequestSchema.safeParse({
          ...validBody,
          location: { latitude: 12.85, longitude: 77.54, accuracy: 0 },
        }).success,
      ).toBe(false);

      expect(
        qrCheckInRequestSchema.safeParse({
          ...validBody,
          location: { latitude: Number.NaN, longitude: 77.54, accuracy: 20 },
        }).success,
      ).toBe(false);
    });

    it("rejects client-computed verdict or identity spoofing fields", () => {
      for (const extra of [
        { isInside: true },
        { distanceMeters: 10 },
        { campusId: "11111111-1111-4111-8111-111111111111" },
        { studentId: "22222222-2222-4222-8222-222222222222" },
      ]) {
        const res = qrCheckInRequestSchema.safeParse({
          ...validBody,
          ...extra,
        });
        expect(res.success).toBe(false);
      }

      const nestedExtra = qrCheckInRequestSchema.safeParse({
        ...validBody,
        location: { ...validBody.location, isInside: true },
      });
      expect(nestedExtra.success).toBe(false);
    });
  });
});
