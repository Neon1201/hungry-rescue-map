import type { Coordinates, RouteSummary } from "../types";

type GoogleRoutesResponse = {
  routes?: Array<{
    distanceMeters?: number;
    duration?: string;
    staticDuration?: string;
    polyline?: {
      encodedPolyline?: string;
    };
  }>;
};

type TomTomRoutePoint = {
  latitude?: number;
  longitude?: number;
};

type TomTomRouteResponse = {
  routes?: Array<{
    summary?: {
      lengthInMeters?: number;
      travelTimeInSeconds?: number;
      trafficDelayInSeconds?: number;
    };
    legs?: Array<{
      points?: TomTomRoutePoint[];
    }>;
  }>;
};

const GOOGLE_ROUTES_ENDPOINT = "/api/google/routes/compute-route";
const TOMTOM_ROUTING_ENDPOINT = "/api/tomtom/routing/calculate-route";

function secondsFromDuration(value?: string): number {
  if (!value) {
    return 0;
  }
  const seconds = Number(value.replace("s", ""));
  return Number.isFinite(seconds) ? seconds : 0;
}

function routeTrafficStatus(delayMinutes: number, durationMinutes: number): RouteSummary["trafficStatus"] {
  if (delayMinutes >= 10 || delayMinutes / Math.max(durationMinutes, 1) >= 0.35) {
    return "heavy";
  }
  if (delayMinutes >= 4 || delayMinutes / Math.max(durationMinutes, 1) >= 0.16) {
    return "moderate";
  }
  return "light";
}

function decodeGooglePolyline(encoded: string): Coordinates[] {
  const coordinates: Coordinates[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte = 0;
    do {
      byte = encoded.charCodeAt(index) - 63;
      index += 1;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index) - 63;
      index += 1;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    coordinates.push({
      lat: lat / 1e5,
      lng: lng / 1e5
    });
  }

  return coordinates;
}

async function fetchGoogleRouteSummary(origin: Coordinates, destination: Coordinates): Promise<RouteSummary> {
  const response = await fetch(GOOGLE_ROUTES_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      origin: {
        location: {
          latLng: {
            latitude: origin.lat,
            longitude: origin.lng
          }
        }
      },
      destination: {
        location: {
          latLng: {
            latitude: destination.lat,
            longitude: destination.lng
          }
        }
      },
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_AWARE",
      polylineQuality: "HIGH_QUALITY",
      languageCode: "en-US",
      units: "METRIC"
    })
  });

  if (!response.ok) {
    throw new Error(`Google Routes request failed: ${response.status}`);
  }

  const data = (await response.json()) as GoogleRoutesResponse;
  const route = data.routes?.[0];
  const encodedPolyline = route?.polyline?.encodedPolyline;
  const coordinates = encodedPolyline ? decodeGooglePolyline(encodedPolyline) : [];
  if (!route || coordinates.length < 2) {
    throw new Error("Google Routes missing route geometry.");
  }

  const durationSeconds = secondsFromDuration(route.duration);
  const staticSeconds = secondsFromDuration(route.staticDuration);
  const durationMinutes = Math.max(1, Math.round(durationSeconds / 60));
  const trafficDelayMinutes = Math.max(0, Math.round((durationSeconds - staticSeconds) / 60));

  return {
    coordinates,
    distanceMeters: route.distanceMeters ?? 0,
    durationMinutes,
    trafficDelayMinutes,
    trafficStatus: routeTrafficStatus(trafficDelayMinutes, durationMinutes),
    provider: "google"
  };
}

async function fetchTomTomRouteSummary(origin: Coordinates, destination: Coordinates): Promise<RouteSummary> {
  const url = new URL(TOMTOM_ROUTING_ENDPOINT, window.location.origin);
  url.searchParams.set("origin", `${origin.lat},${origin.lng}`);
  url.searchParams.set("destination", `${destination.lat},${destination.lng}`);
  url.searchParams.set("routeType", "fastest");
  url.searchParams.set("traffic", "true");

  const response = await fetch(url.toString(), { method: "GET" });
  if (!response.ok) {
    throw new Error(`TomTom route request failed: ${response.status}`);
  }

  const data = (await response.json()) as TomTomRouteResponse;
  const route = data.routes?.[0];
  const points = route?.legs?.[0]?.points ?? [];
  const coordinates = points
    .map((point) => {
      const lat = point.latitude;
      const lng = point.longitude;
      if (typeof lat !== "number" || typeof lng !== "number") {
        return null;
      }
      return { lat, lng };
    })
    .filter((point): point is Coordinates => point !== null);

  if (coordinates.length < 2) {
    throw new Error("TomTom route missing route points.");
  }

  const durationMinutes = Math.max(1, Math.round((route?.summary?.travelTimeInSeconds ?? 0) / 60));
  const trafficDelayMinutes = Math.max(0, Math.round((route?.summary?.trafficDelayInSeconds ?? 0) / 60));

  return {
    coordinates,
    distanceMeters: route?.summary?.lengthInMeters ?? 0,
    durationMinutes,
    trafficDelayMinutes,
    trafficStatus: routeTrafficStatus(trafficDelayMinutes, durationMinutes),
    provider: "tomtom"
  };
}

export async function fetchRouteSummary(origin: Coordinates, destination: Coordinates): Promise<RouteSummary> {
  try {
    return await fetchGoogleRouteSummary(origin, destination);
  } catch (error) {
    console.warn("Google Routes unavailable. Falling back to TomTom.", error);
    return fetchTomTomRouteSummary(origin, destination);
  }
}
