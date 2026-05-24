import type { Coordinates } from "../types";

type TomTomSearchResult = {
  position?: {
    lat?: number;
    lon?: number;
  };
  address?: {
    freeformAddress?: string;
  };
  poi?: {
    name?: string;
  };
};

type TomTomSearchResponse = {
  results?: TomTomSearchResult[];
};

export type LocationSuggestion = {
  id: string;
  name: string;
  address: string;
  position: Coordinates;
};

const TOMTOM_FUZZY_ENDPOINT = "/api/tomtom/search/fuzzy";

export async function searchLocationSuggestions(
  query: string,
  center: Coordinates,
  limit = 6
): Promise<LocationSuggestion[]> {
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 2) {
    return [];
  }

  const url = new URL(TOMTOM_FUZZY_ENDPOINT, window.location.origin);
  url.searchParams.set("query", normalizedQuery);
  url.searchParams.set("lat", String(center.lat));
  url.searchParams.set("lon", String(center.lng));
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("language", "en-US");

  const response = await fetch(url.toString(), { method: "GET" });
  if (!response.ok) {
    throw new Error(`TomTom location search failed: ${response.status}`);
  }

  const data = (await response.json()) as TomTomSearchResponse;
  const seen = new Set<string>();
  const suggestions: LocationSuggestion[] = [];

  for (const result of data.results ?? []) {
    const lat = result.position?.lat;
    const lon = result.position?.lon;
    if (typeof lat !== "number" || typeof lon !== "number") {
      continue;
    }

    const name = result.poi?.name?.trim() || result.address?.freeformAddress?.trim() || normalizedQuery;
    const address = result.address?.freeformAddress?.trim() || name;
    const id = `${lat.toFixed(6)},${lon.toFixed(6)}:${name}`;
    if (seen.has(id)) {
      continue;
    }

    seen.add(id);
    suggestions.push({
      id,
      name,
      address,
      position: { lat, lng: lon }
    });
  }

  return suggestions;
}
