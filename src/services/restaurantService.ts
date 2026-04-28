import type { Coordinates, Restaurant } from "../types";

type OverpassElement = {
  id: number;
  lat: number;
  lon: number;
  tags?: {
    name?: string;
    amenity?: string;
    cuisine?: string;
    opening_hours?: string;
  };
};

type OverpassResponse = {
  elements: OverpassElement[];
};

const OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";
const DEFAULT_RADIUS_METERS = 1_500;
const MAX_RESULTS = 30;

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

function distanceMeters(from: Coordinates, to: Coordinates): number {
  const earthRadius = 6_371_000;
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadius * c);
}

function toCategory(tags: OverpassElement["tags"]): string {
  const cuisine = tags?.cuisine?.split(";")[0]?.trim();
  if (cuisine) {
    return cuisine
      .split("_")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  switch (tags?.amenity) {
    case "fast_food":
      return "Fast Food";
    case "cafe":
      return "Cafe";
    default:
      return "Restaurant";
  }
}

function toRestaurant(center: Coordinates, element: OverpassElement, nowIso: string): Restaurant | null {
  const name = element.tags?.name?.trim();
  if (!name) {
    return null;
  }

  const position = { lat: element.lat, lng: element.lon };
  return {
    id: `osm-${element.id}`,
    name,
    category: toCategory(element.tags),
    position,
    distanceMeters: distanceMeters(center, position),
    // Overpass opening_hours parsing is complex. Treat unknown as open for MVP.
    isOpen: true,
    rating: 4.0,
    lastUpdatedAt: nowIso
  };
}

function buildQuery(center: Coordinates, radiusMeters: number): string {
  return `
[out:json][timeout:25];
(
  node["amenity"~"restaurant|fast_food|cafe"](around:${radiusMeters},${center.lat},${center.lng});
);
out body;
`;
}

export async function fetchNearbyRestaurants(center: Coordinates, radiusMeters = DEFAULT_RADIUS_METERS): Promise<Restaurant[]> {
  const query = buildQuery(center, radiusMeters);
  const response = await fetch(OVERPASS_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: `data=${encodeURIComponent(query)}`
  });

  if (!response.ok) {
    throw new Error(`Overpass request failed: ${response.status}`);
  }

  const data = (await response.json()) as OverpassResponse;
  const nowIso = new Date().toISOString();

  return data.elements
    .map((element) => toRestaurant(center, element, nowIso))
    .filter((item): item is Restaurant => item !== null)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, MAX_RESULTS);
}
