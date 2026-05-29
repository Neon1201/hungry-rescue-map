import type { Coordinates, Restaurant, RestaurantDataError } from "../types";
import {
  fetchAucklandCachedGoogleRestaurants,
  fetchAucklandSyntheticRestaurants,
  isInAuckland,
  type AucklandRestaurantScope
} from "./aucklandSyntheticRestaurantService";

type GooglePlace = {
  id?: string;
  displayName?: {
    text?: string;
  };
  location?: {
    latitude?: number;
    longitude?: number;
  };
  primaryType?: string;
  primaryTypeDisplayName?: {
    text?: string;
  };
  rating?: number;
  userRatingCount?: number;
  photos?: Array<{
    name?: string;
  }>;
  googleMapsUri?: string;
};

type GooglePlacesSearchResponse = {
  places?: GooglePlace[];
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: Array<{
      reason?: string;
      metadata?: {
        service?: string;
      };
    }>;
  };
};

const GOOGLE_PLACES_ENDPOINT = "/api/google/places/search";
const DEFAULT_RADIUS_METERS = 3_000;
const MAX_RESULTS = 30;
const FALLBACK_RESTAURANTS = [
  { name: "All Star Cafe", category: "Cafe", latOffset: 0.0011, lngOffset: -0.001, rating: 4.4 },
  { name: "Nakama Sushi", category: "Sushi", latOffset: -0.001, lngOffset: 0.0013, rating: 4.7 },
  { name: "Spice of America", category: "Indian", latOffset: 0.0018, lngOffset: 0.0018, rating: 4.2 },
  { name: "Pizza Zone N Grill", category: "Pizza", latOffset: -0.0016, lngOffset: -0.0019, rating: 4.1 },
  { name: "Daily Bread", category: "Bakery", latOffset: 0.0024, lngOffset: -0.0006, rating: 4.6 },
  { name: "Zenpo Ramen", category: "Ramen", latOffset: -0.0022, lngOffset: 0.0004, rating: 4.5 },
  { name: "Green Bowl", category: "Healthy", latOffset: 0.0003, lngOffset: 0.0026, rating: 4.3 },
  { name: "Krispy Chicken", category: "Fried Chicken", latOffset: -0.0026, lngOffset: -0.0009, rating: 4.0 },
  { name: "Taj Pizza", category: "Pizza", latOffset: 0.003, lngOffset: 0.0011, rating: 4.8 },
  { name: "Beit Rima", category: "Middle Eastern", latOffset: -0.0004, lngOffset: -0.003, rating: 4.5 },
  { name: "Happy Donuts", category: "Donuts", latOffset: 0.0021, lngOffset: 0.0031, rating: 4.2 },
  { name: "The Bite", category: "Mediterranean", latOffset: -0.003, lngOffset: 0.0023, rating: 4.4 }
];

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

function stableRating(id: string, category: string): number {
  const seed = [...`${id}-${category}`].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return Math.round((3.7 + (seed % 13) / 10) * 10) / 10;
}

function normalizeGoogleCategory(place: GooglePlace): string {
  const displayName = place.primaryTypeDisplayName?.text?.trim();
  if (displayName) {
    return displayName;
  }

  const primaryType = place.primaryType?.replaceAll("_", " ").trim();
  if (!primaryType) {
    return "Restaurant";
  }

  return primaryType
    .split(" ")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

function fallbackRestaurants(center: Coordinates, nowIso: string): Restaurant[] {
  return FALLBACK_RESTAURANTS.map((venue, index) => {
    const position = {
      lat: center.lat + venue.latOffset,
      lng: center.lng + venue.lngOffset
    };
    const id = `demo-${index}-${venue.name.toLowerCase().replaceAll(" ", "-")}`;
    return {
      id,
      provider: "demo" as const,
      name: venue.name,
      category: venue.category,
      position,
      distanceMeters: distanceMeters(center, position),
      rating: venue.rating,
      userRatingCount: 100 + index * 23,
      lastUpdatedAt: nowIso
    };
  }).sort((a, b) => a.distanceMeters - b.distanceMeters);
}

function demoRestaurantsEnabled(): boolean {
  return import.meta.env.VITE_ENABLE_DEMO_RESTAURANTS === "true";
}

function googleErrorFromResponse(data: GooglePlacesSearchResponse, status: number): RestaurantDataError {
  const details = data.error?.details ?? [];
  const reason = details.find((detail) => typeof detail.reason === "string")?.reason;
  return {
    provider: "google",
    code: reason ?? data.error?.status ?? String(status),
    message: data.error?.message ?? `Google Places request failed: ${status}`
  };
}

function toGoogleRestaurant(center: Coordinates, place: GooglePlace, nowIso: string): Restaurant | null {
  const name = place.displayName?.text?.trim();
  const lat = place.location?.latitude;
  const lng = place.location?.longitude;
  const placeId = place.id?.trim();
  if (!name || !placeId || typeof lat !== "number" || typeof lng !== "number") {
    return null;
  }

  const position = { lat, lng };
  const category = normalizeGoogleCategory(place);

  return {
    id: `google-${placeId}`,
    provider: "google",
    placeId,
    name,
    category,
    position,
    distanceMeters: distanceMeters(center, position),
    rating: typeof place.rating === "number" ? Math.round(place.rating * 10) / 10 : stableRating(placeId, category),
    userRatingCount: place.userRatingCount,
    googleMapsUri: place.googleMapsUri,
    lastUpdatedAt: nowIso
  };
}

async function fetchGoogleRestaurants(center: Coordinates, radiusMeters: number, nowIso: string): Promise<Restaurant[]> {
  const response = await fetch(GOOGLE_PLACES_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      textQuery: "restaurant",
      pageSize: 20,
      includedType: "restaurant",
      strictTypeFiltering: false,
      locationBias: {
        circle: {
          center: {
            latitude: center.lat,
            longitude: center.lng
          },
          radius: radiusMeters
        }
      }
    })
  });

  const data = (await response.json()) as GooglePlacesSearchResponse;
  if (!response.ok) {
    throw googleErrorFromResponse(data, response.status);
  }

  return (data.places ?? [])
    .map((place) => toGoogleRestaurant(center, place, nowIso))
    .filter((item): item is Restaurant => item !== null)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, MAX_RESULTS);
}

export async function fetchNearbyRestaurants(
  center: Coordinates,
  radiusMeters = DEFAULT_RADIUS_METERS,
  scope: AucklandRestaurantScope = "nearby"
): Promise<Restaurant[]> {
  const nowIso = new Date().toISOString();

  if (isInAuckland(center)) {
    const cachedGoogleRestaurants = await fetchAucklandCachedGoogleRestaurants(center, nowIso, scope);
    if (cachedGoogleRestaurants.length > 0) {
      return cachedGoogleRestaurants;
    }
  }

  try {
    const googleRestaurants = await fetchGoogleRestaurants(center, radiusMeters, nowIso);
    if (googleRestaurants.length > 0) {
      return googleRestaurants;
    }
  } catch (error) {
    if (isInAuckland(center)) {
      const aucklandRestaurants = await fetchAucklandSyntheticRestaurants(center, nowIso, scope);
      if (aucklandRestaurants.length > 0) {
        return aucklandRestaurants;
      }
    }

    if (!demoRestaurantsEnabled()) {
      throw error;
    }
    console.warn("Google Places unavailable. Using explicitly enabled demo restaurants.", error);
  }

  if (isInAuckland(center)) {
    const aucklandRestaurants = await fetchAucklandSyntheticRestaurants(center, nowIso, scope);
    if (aucklandRestaurants.length > 0) {
      return aucklandRestaurants;
    }
  }

  if (demoRestaurantsEnabled()) {
    return fallbackRestaurants(center, nowIso);
  }

  throw {
    provider: "google",
    code: "NO_RESULTS",
    message: "Google Places returned no nearby restaurants."
  } satisfies RestaurantDataError;
}
