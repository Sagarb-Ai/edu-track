export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface GeolocationPayload extends Coordinates {
  accuracy: number;
}

export interface AcquiredGeolocation extends GeolocationPayload {
  timestamp: number;
}

export interface CampusGeofenceConfig extends Coordinates {
  name: string;
  radiusMeters: number;
  maxAccuracyMeters: number;
}

export const EARTH_RADIUS_METERS = 6_371_000;

export const KSSEM_CAMPUS: CampusGeofenceConfig = {
  name: "K S School of Engineering and Management",
  latitude: 12.859314,
  longitude: 77.542758,
  radiusMeters: 300,
  maxAccuracyMeters: 150,
};

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes the great-circle distance in metres between two WGS84 coordinates
 * using the haversine formula.
 */
export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);

  const h = Math.min(
    1,
    sinHalfLat * sinHalfLat +
      Math.cos(lat1) * Math.cos(lat2) * sinHalfLon * sinHalfLon,
  );

  const centralAngle =
    2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));

  return EARTH_RADIUS_METERS * centralAngle;
}

/**
 * Formats a distance in metres into a readable string (e.g. "850 m", "2.4 km").
 */
export function formatDistanceMeters(distanceMeters: number): string {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) {
    return "0 m";
  }

  const roundedMeters = Math.round(distanceMeters);
  if (roundedMeters < 1000) {
    return `${roundedMeters} m`;
  }

  return `${(distanceMeters / 1000).toFixed(1)} km`;
}
