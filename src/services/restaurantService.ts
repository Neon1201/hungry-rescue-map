import type { Coordinates, Restaurant } from "../types";
import { pickCategoryImageUrl } from "./categoryImagePool";

type FoursquareVenue = {
  fsq_place_id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  categories?: Array<{
    name?: string;
    short_name?: string;
  }>;
  distance?: number;
};

type FoursquareSearchResponse = {
  results?: FoursquareVenue[];
};

const FOURSQUARE_ENDPOINT = "/api/foursquare/places/search";
const DEFAULT_RADIUS_METERS = 3_000;
const MAX_RESULTS = 30;
const SEARCH_FIELDS = "fsq_place_id,name,latitude,longitude,categories,distance";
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

function toCategory(categories: FoursquareVenue["categories"]): string {
  const primary = categories?.[0];
  return primary?.short_name?.trim() || primary?.name?.trim() || "Restaurant";
}

function toRestaurant(center: Coordinates, venue: FoursquareVenue, nowIso: string): Restaurant | null {
  const name = venue.name?.trim();
  const lat = venue.latitude;
  const lng = venue.longitude;
  if (!name || typeof lat !== "number" || typeof lng !== "number") {
    return null;
  }

  const position = { lat, lng };
  const category = toCategory(venue.categories);
  const id = `fsq-${venue.fsq_place_id}`;
  return {
    id,
    name,
    category,
    position,
    distanceMeters: venue.distance ?? distanceMeters(center, position),
    imageUrl: pickCategoryImageUrl(category, id),
    lastUpdatedAt: nowIso
  };
}

export async function fetchNearbyRestaurants(center: Coordinates, radiusMeters = DEFAULT_RADIUS_METERS): Promise<Restaurant[]> {
  const url = new URL(FOURSQUARE_ENDPOINT, window.location.origin);
  url.searchParams.set("query", "restaurant");
  url.searchParams.set("ll", `${center.lat},${center.lng}`);
  url.searchParams.set("radius", String(radiusMeters));
  url.searchParams.set("limit", String(MAX_RESULTS));
  url.searchParams.set("fields", SEARCH_FIELDS);
  url.searchParams.set("sort", "DISTANCE");
  url.searchParams.set("open_now", "true");

  const response = await fetch(url.toString(), { method: "GET" });

  if (!response.ok) {
    throw new Error(`Foursquare request failed: ${response.status}`);
  }

  const data = (await response.json()) as FoursquareSearchResponse;
  const nowIso = new Date().toISOString();
  const venues = data.results ?? [];

  return venues
    .map((venue) => toRestaurant(center, venue, nowIso))
    .filter((item): item is Restaurant => item !== null)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, MAX_RESULTS);
}
