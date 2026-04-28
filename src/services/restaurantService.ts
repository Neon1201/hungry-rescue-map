import type { Coordinates, Restaurant } from "../types";

type FoursquareVenue = {
  id: string;
  name: string;
  location?: {
    lat?: number;
    lng?: number;
    distance?: number;
  };
  categories?: Array<{
    shortName?: string;
    name?: string;
  }>;
};

type FoursquareSearchResponse = {
  response?: {
    venues?: FoursquareVenue[];
  };
};

type FoursquarePhotoResponse = {
  response?: {
    photos?: {
      items?: Array<{
        prefix?: string;
        suffix?: string;
      }>;
    };
  };
};

const FOURSQUARE_ENDPOINT = "https://api.foursquare.com/v2/venues/search";
const FOURSQUARE_VENUE_ENDPOINT = "https://api.foursquare.com/v2/venues";
const DEFAULT_RADIUS_METERS = 1_500;
const MAX_RESULTS = 30;
const DEFAULT_VERSION_DATE = "20260428";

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
  return primary?.shortName?.trim() || primary?.name?.trim() || "Restaurant";
}

function toRestaurant(center: Coordinates, venue: FoursquareVenue, nowIso: string, imageUrl?: string): Restaurant | null {
  const name = venue.name?.trim();
  const lat = venue.location?.lat;
  const lng = venue.location?.lng;
  if (!name || typeof lat !== "number" || typeof lng !== "number") {
    return null;
  }

  const position = { lat, lng };
  return {
    id: `fsq-${venue.id}`,
    name,
    category: toCategory(venue.categories),
    position,
    distanceMeters: venue.location?.distance ?? distanceMeters(center, position),
    imageUrl,
    // Venue Search does not reliably expose open status here. Treat unknown as open for MVP.
    isOpen: true,
    rating: 4.0,
    lastUpdatedAt: nowIso
  };
}

function getFoursquareCredentials(): { clientId: string; clientSecret: string } {
  const clientId = import.meta.env.VITE_FOURSQUARE_CLIENT_ID?.trim();
  const clientSecret = import.meta.env.VITE_FOURSQUARE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Missing Foursquare credentials. Set VITE_FOURSQUARE_CLIENT_ID and VITE_FOURSQUARE_CLIENT_SECRET.");
  }

  return { clientId, clientSecret };
}

async function fetchVenuePhotoUrl(
  venueId: string,
  clientId: string,
  clientSecret: string
): Promise<string | undefined> {
  const url = new URL(`${FOURSQUARE_VENUE_ENDPOINT}/${venueId}/photos`);
  url.searchParams.set("limit", "1");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("client_secret", clientSecret);
  url.searchParams.set("v", DEFAULT_VERSION_DATE);

  const response = await fetch(url.toString(), { method: "GET" });
  if (!response.ok) {
    return undefined;
  }

  const data = (await response.json()) as FoursquarePhotoResponse;
  const item = data.response?.photos?.items?.[0];
  if (!item?.prefix || !item?.suffix) {
    return undefined;
  }

  return `${item.prefix}300x300${item.suffix}`;
}

export async function fetchNearbyRestaurants(center: Coordinates, radiusMeters = DEFAULT_RADIUS_METERS): Promise<Restaurant[]> {
  const { clientId, clientSecret } = getFoursquareCredentials();
  const url = new URL(FOURSQUARE_ENDPOINT);
  url.searchParams.set("ll", `${center.lat},${center.lng}`);
  url.searchParams.set("intent", "browse");
  url.searchParams.set("radius", String(radiusMeters));
  url.searchParams.set("limit", String(MAX_RESULTS));
  url.searchParams.set("categoryId", "4d4b7105d754a06374d81259");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("client_secret", clientSecret);
  url.searchParams.set("v", DEFAULT_VERSION_DATE);

  const response = await fetch(url.toString(), { method: "GET" });

  if (!response.ok) {
    throw new Error(`Foursquare request failed: ${response.status}`);
  }

  const data = (await response.json()) as FoursquareSearchResponse;
  const nowIso = new Date().toISOString();
  const venues = data.response?.venues ?? [];
  // Fetch one image per venue; on any failure we still return venue data without image.
  const restaurants = await Promise.all(
    venues.map(async (venue) => {
      const imageUrl = await fetchVenuePhotoUrl(venue.id, clientId, clientSecret);
      return toRestaurant(center, venue, nowIso, imageUrl);
    })
  );

  return restaurants
    .filter((item): item is Restaurant => item !== null)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, MAX_RESULTS);
}
