import type { Coordinates } from "../types";

type TomTomRoutePoint = {
  latitude?: number;
  longitude?: number;
};

type TomTomRouteResponse = {
  routes?: Array<{
    legs?: Array<{
      points?: TomTomRoutePoint[];
    }>;
  }>;
};

const TOMTOM_ROUTING_ENDPOINT = "/api/tomtom/routing/calculate-route";

export async function fetchRouteCoordinates(origin: Coordinates, destination: Coordinates): Promise<Coordinates[]> {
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
  const points = data.routes?.[0]?.legs?.[0]?.points ?? [];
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

  return coordinates;
}
