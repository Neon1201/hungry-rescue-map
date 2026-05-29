import type { Coordinates, Restaurant } from "../types";

type AucklandCsvRow = {
  CuisineType: string;
  RestaurantID: string;
  RestaurantName: string;
  SyntheticRestaurantName?: string;
  Segment: string;
  Subregion: string;
  MonthlyOrders: string;
  UberEatsOrders: string;
  DoorDashOrders: string;
  SelfDeliveryOrders: string;
  DeliveryRadiusKM: string;
  Latitude?: string;
  Longitude?: string;
  GooglePlaceID?: string;
  GoogleRestaurantName?: string;
  GooglePrimaryType?: string;
  GoogleRating?: string;
  GoogleUserRatingCount?: string;
  GoogleMapsUri?: string;
};

const AUCKLAND_ENRICHED_DATA_URL = "/data/auckland-restaurants-google-enriched.csv";
const AUCKLAND_DATA_URL = "/data/auckland-restaurants-synthetic.csv";
const MAX_SYNTHETIC_RESULTS = 30;
export type AucklandRestaurantScope = "nearby" | "all";

const AUCKLAND_BOUNDS = {
  north: -36.66,
  south: -37.08,
  west: 174.45,
  east: 175.05
};

const SUBREGION_CENTERS: Record<string, Coordinates> = {
  CBD: { lat: -36.8485, lng: 174.7633 },
  "North Shore": { lat: -36.7892, lng: 174.7577 },
  "South Auckland": { lat: -36.9844, lng: 174.8784 },
  "West Auckland": { lat: -36.8588, lng: 174.6296 }
};

let cachedRows: { rows: AucklandCsvRow[]; source: "google-cache" | "auckland-synthetic" } | null = null;

function parseCsv(text: string): AucklandCsvRow[] {
  function parseCsvLine(line: string): string[] {
    const values: string[] = [];
    let current = "";
    let quoted = false;

    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      const next = line[index + 1];
      if (char === "\"" && quoted && next === "\"") {
        current += "\"";
        index += 1;
      } else if (char === "\"") {
        quoted = !quoted;
      } else if (char === "," && !quoted) {
        values.push(current);
        current = "";
      } else {
        current += char;
      }
    }

    values.push(current);
    return values;
  }

  const [headerLine, ...lines] = text.trim().split(/\r?\n/);
  const headers = parseCsvLine(headerLine);

  return lines
    .map((line) => {
      const values = parseCsvLine(line);
      return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])) as AucklandCsvRow;
    })
    .filter((row) => row.RestaurantID && row.RestaurantName);
}

async function fetchCsvRows(url: string): Promise<AucklandCsvRow[] | null> {
  const response = await fetch(url);
  if (!response.ok) {
    return null;
  }
  return parseCsv(await response.text());
}

async function loadRows(): Promise<{ rows: AucklandCsvRow[]; source: "google-cache" | "auckland-synthetic" }> {
  if (cachedRows) {
    return cachedRows;
  }

  const enrichedRows = await fetchCsvRows(AUCKLAND_ENRICHED_DATA_URL);
  if (enrichedRows?.some((row) => row.GooglePlaceID || row.GoogleRestaurantName)) {
    cachedRows = { rows: enrichedRows, source: "google-cache" };
    return cachedRows;
  }

  const syntheticRows = await fetchCsvRows(AUCKLAND_DATA_URL);
  if (!syntheticRows) {
    throw new Error("Failed to load Auckland synthetic restaurants");
  }

  cachedRows = { rows: syntheticRows, source: "auckland-synthetic" };
  return cachedRows;
}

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

  return Math.round(earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function hashText(value: string): number {
  return [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function deterministicPosition(row: AucklandCsvRow): Coordinates {
  const lat = Number(row.Latitude);
  const lng = Number(row.Longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }

  const center = SUBREGION_CENTERS[row.Subregion] ?? SUBREGION_CENTERS.CBD;
  const seed = hashText(`${row.RestaurantID}-${row.RestaurantName}`);
  const angle = ((seed % 360) * Math.PI) / 180;
  const radiusKm = 0.4 + ((seed % 100) / 100) * 4.8;
  const latOffset = (Math.cos(angle) * radiusKm) / 111;
  const lngOffset = (Math.sin(angle) * radiusKm) / (111 * Math.cos(toRadians(center.lat)));

  return {
    lat: center.lat + latOffset,
    lng: center.lng + lngOffset
  };
}

function syntheticRating(row: AucklandCsvRow): number {
  const googleRating = Number(row.GoogleRating);
  if (Number.isFinite(googleRating) && googleRating > 0) {
    return Math.round(googleRating * 10) / 10;
  }

  const monthlyOrders = Number(row.MonthlyOrders) || 0;
  const deliveryRadius = Number(row.DeliveryRadiusKM) || 8;
  const seed = hashText(row.RestaurantID);
  const base = 3.8 + Math.min(monthlyOrders / 3000, 0.6) - Math.max((deliveryRadius - 12) * 0.025, 0);
  return Math.round(Math.min(4.9, Math.max(3.6, base + (seed % 7) / 20)) * 10) / 10;
}

function syntheticRatingCount(row: AucklandCsvRow): number {
  const googleRatingCount = Number(row.GoogleUserRatingCount);
  if (Number.isFinite(googleRatingCount) && googleRatingCount > 0) {
    return Math.round(googleRatingCount);
  }

  const platformOrders =
    (Number(row.UberEatsOrders) || 0) +
    (Number(row.DoorDashOrders) || 0) +
    (Number(row.SelfDeliveryOrders) || 0);
  return Math.max(24, Math.round(platformOrders * 0.32));
}

export function isInAuckland(center: Coordinates): boolean {
  return (
    center.lat <= AUCKLAND_BOUNDS.north &&
    center.lat >= AUCKLAND_BOUNDS.south &&
    center.lng >= AUCKLAND_BOUNDS.west &&
    center.lng <= AUCKLAND_BOUNDS.east
  );
}

async function buildAucklandRestaurants(
  center: Coordinates,
  nowIso: string,
  scope: AucklandRestaurantScope = "nearby"
): Promise<{ restaurants: Restaurant[]; source: "google-cache" | "auckland-synthetic" }> {
  const { rows, source } = await loadRows();
  const displayNameCounts = new Map<string, number>();
  const restaurants = rows.map((row) => {
    const position = deterministicPosition(row);
    const distance = distanceMeters(center, position);
    const deliveryRadiusKm = Number(row.DeliveryRadiusKM) || 8;
    const id = `auckland-synthetic-${row.RestaurantID}`;
    const baseName = row.GoogleRestaurantName || row.RestaurantName;
    const displayCount = (displayNameCounts.get(baseName) ?? 0) + 1;
    displayNameCounts.set(baseName, displayCount);
    const displayName = row.GoogleRestaurantName || displayCount === 1
      ? baseName
      : `${baseName} (${row.Subregion || "Auckland"} ${displayCount})`;

    return {
      id,
      provider: row.GooglePlaceID || row.GoogleRestaurantName ? "google-cache" as const : source,
      placeId: row.GooglePlaceID || undefined,
      name: displayName,
      category: row.GooglePrimaryType || row.CuisineType,
      segment: row.Segment,
      subregion: row.Subregion,
      position,
      distanceMeters: distance,
      rating: syntheticRating(row),
      userRatingCount: syntheticRatingCount(row),
      googleMapsUri: row.GoogleMapsUri || undefined,
      lastUpdatedAt: nowIso,
      monthlyOrders: Number(row.MonthlyOrders) || undefined,
      platformOrders: {
        uberEats: Number(row.UberEatsOrders) || undefined,
        doorDash: Number(row.DoorDashOrders) || undefined,
        selfDelivery: Number(row.SelfDeliveryOrders) || undefined
      },
      deliveryRadiusKm
    } satisfies Restaurant;
  });

  const inRadius = restaurants.filter((restaurant) => {
    const deliveryRadiusMeters = (restaurant.deliveryRadiusKm ?? 0) * 1000;
    return deliveryRadiusMeters > 0 && restaurant.distanceMeters <= deliveryRadiusMeters;
  });

  const scopedRestaurants = scope === "all" ? restaurants : inRadius.length > 0 ? inRadius : restaurants;
  const sortedRestaurants = scopedRestaurants.sort((a, b) => {
    const monthlyDelta = (b.monthlyOrders ?? 0) - (a.monthlyOrders ?? 0);
    return a.distanceMeters - b.distanceMeters || monthlyDelta;
  });

  return {
    source,
    restaurants: scope === "all" ? sortedRestaurants : sortedRestaurants.slice(0, MAX_SYNTHETIC_RESULTS)
  };
}

export async function fetchAucklandCachedGoogleRestaurants(
  center: Coordinates,
  nowIso: string,
  scope: AucklandRestaurantScope = "nearby"
): Promise<Restaurant[]> {
  const { restaurants, source } = await buildAucklandRestaurants(center, nowIso, scope);
  return source === "google-cache" ? restaurants : [];
}

export async function fetchAucklandSyntheticRestaurants(
  center: Coordinates,
  nowIso: string,
  scope: AucklandRestaurantScope = "nearby"
): Promise<Restaurant[]> {
  const { restaurants } = await buildAucklandRestaurants(center, nowIso, scope);
  return restaurants;
}
