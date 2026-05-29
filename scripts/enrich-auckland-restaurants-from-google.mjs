import fs from "node:fs/promises";
import path from "node:path";

const DEFAULT_INPUT = "public/data/auckland-restaurants-synthetic.csv";
const DEFAULT_OUTPUT = "public/data/auckland-restaurants-google-enriched.csv";
const GOOGLE_TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const GOOGLE_NEARBY_SEARCH_URL = "https://places.googleapis.com/v1/places:searchNearby";
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.location",
  "places.primaryTypeDisplayName",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri"
].join(",");

const SUBREGION_CENTERS = {
  CBD: { lat: -36.8485, lng: 174.7633 },
  "North Shore": { lat: -36.7892, lng: 174.7577 },
  "South Auckland": { lat: -36.9844, lng: 174.8784 },
  "West Auckland": { lat: -36.8588, lng: 174.6296 }
};

function parseArgs(argv) {
  const args = {
    input: DEFAULT_INPUT,
    output: DEFAULT_OUTPUT,
    limit: Number.POSITIVE_INFINITY,
    start: 0,
    radiusMeters: 2500,
    delayMs: 120
  };

  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === "--input" && value) {
      args.input = value;
      i += 1;
    } else if (key === "--output" && value) {
      args.output = value;
      i += 1;
    } else if (key === "--limit" && value) {
      args.limit = Number(value);
      i += 1;
    } else if (key === "--start" && value) {
      args.start = Number(value);
      i += 1;
    } else if (key === "--radius" && value) {
      args.radiusMeters = Number(value);
      i += 1;
    } else if (key === "--delay" && value) {
      args.delayMs = Number(value);
      i += 1;
    }
  }

  return args;
}

async function loadLocalEnv() {
  for (const file of [".env.local", ".env"]) {
    try {
      const text = await fs.readFile(path.resolve(file), "utf8");
      for (const line of text.split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (!match) {
          continue;
        }
        const [, key, rawValue] = match;
        if (process.env[key]) {
          continue;
        }
        process.env[key] = rawValue.trim().replace(/^['"]|['"]$/g, "");
      }
    } catch {
      // Local env files are optional.
    }
  }
}

function googleKey() {
  return (
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim()
  );
}

function parseCsvLine(line) {
  const values = [];
  let current = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];
    if (char === "\"" && quoted && next === "\"") {
      current += "\"";
      i += 1;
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

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = parseCsvLine(lines[0]);
  return {
    headers,
    rows: lines.slice(1).map((line) => {
      const values = parseCsvLine(line);
      return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
    })
  };
}

function csvValue(value) {
  const text = value == null ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll("\"", "\"\"")}"` : text;
}

function stringifyCsv(headers, rows) {
  return [
    headers.map(csvValue).join(","),
    ...rows.map((row) => headers.map((header) => csvValue(row[header])).join(","))
  ].join("\n") + "\n";
}

function ensureHeaders(headers, additions) {
  const next = [...headers];
  for (const header of additions) {
    if (!next.includes(header)) {
      next.push(header);
    }
  }
  return next;
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}

function hashText(value) {
  return [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function deterministicPosition(row) {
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

function distanceMeters(from, to) {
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

async function sleep(ms) {
  if (ms > 0) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
}

function searchQueryForCuisine(cuisineType) {
  const queries = {
    Burgers: "burger restaurant",
    "Chicken Dishes": "chicken restaurant",
    Chinese: "chinese restaurant",
    Indian: "indian restaurant",
    Japanese: "japanese restaurant",
    "Kebabs/Mediterranean": "kebab mediterranean restaurant",
    Pizza: "pizza restaurant",
    Thai: "thai restaurant"
  };

  return queries[cuisineType] ?? `${cuisineType} restaurant`;
}

async function searchGooglePlace({ apiKey, row, position, radiusMeters }) {
  const textResponse = await fetch(GOOGLE_TEXT_SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": FIELD_MASK
    },
    body: JSON.stringify({
      textQuery: searchQueryForCuisine(row.CuisineType),
      pageSize: 20,
      includedType: "restaurant",
      strictTypeFiltering: false,
      locationBias: {
        circle: {
          center: {
            latitude: position.lat,
            longitude: position.lng
          },
          radius: radiusMeters
        }
      }
    })
  });

  const textData = await textResponse.json();
  if (!textResponse.ok) {
    const reason = textData.error?.details?.find((detail) => typeof detail.reason === "string")?.reason;
    throw new Error(reason ?? textData.error?.status ?? `HTTP_${textResponse.status}`);
  }

  if (textData.places?.length) {
    return textData.places;
  }

  const nearbyResponse = await fetch(GOOGLE_NEARBY_SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": FIELD_MASK
    },
    body: JSON.stringify({
      includedTypes: ["restaurant"],
      maxResultCount: 20,
      rankPreference: "DISTANCE",
      locationRestriction: {
        circle: {
          center: {
            latitude: position.lat,
            longitude: position.lng
          },
          radius: radiusMeters
        }
      }
    })
  });

  const nearbyData = await nearbyResponse.json();
  if (!nearbyResponse.ok) {
    const reason = nearbyData.error?.details?.find((detail) => typeof detail.reason === "string")?.reason;
    throw new Error(reason ?? nearbyData.error?.status ?? `HTTP_${nearbyResponse.status}`);
  }

  if (nearbyData.places?.length) {
    return nearbyData.places;
  }
  return [];
}

function bestPlace(places, position, usedPlaceIds) {
  const candidates = places
    .map((place) => {
      const lat = place.location?.latitude;
      const lng = place.location?.longitude;
      if (!place.id || !place.displayName?.text || typeof lat !== "number" || typeof lng !== "number") {
        return null;
      }
      if (usedPlaceIds.has(place.id)) {
        return null;
      }
      const distance = distanceMeters(position, { lat, lng });
      return { place, distance, score: distance };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score);

  return candidates[0] ?? null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  await loadLocalEnv();
  const apiKey = googleKey();
  if (!apiKey || !apiKey.startsWith("AIza")) {
    console.error("Missing valid Google Maps API key. Set VITE_GOOGLE_MAPS_API_KEY, GOOGLE_MAPS_API_KEY, or GOOGLE_API_KEY.");
    process.exitCode = 2;
    return;
  }

  const csvPath = path.resolve(args.input);
  const outputPath = path.resolve(args.output);
  const parsed = parseCsv(await fs.readFile(csvPath, "utf8"));
  const headers = ensureHeaders(parsed.headers, [
    "SyntheticRestaurantName",
    "Latitude",
    "Longitude",
    "GooglePlaceID",
    "GoogleRestaurantName",
    "GooglePrimaryType",
    "GoogleRating",
    "GoogleUserRatingCount",
    "GoogleLookupDistanceMeters",
    "GoogleMapsUri",
    "GoogleLookupStatus",
    "GoogleLookupUpdatedAt"
  ]);
  const usedPlaceIds = new Set(parsed.rows.map((row) => row.GooglePlaceID).filter(Boolean));
  const end = Math.min(parsed.rows.length, args.start + args.limit);
  let updated = 0;
  let failed = 0;

  for (let index = args.start; index < end; index += 1) {
    const row = parsed.rows[index];
    const position = deterministicPosition(row);
    row.Latitude = String(Number(position.lat.toFixed(7)));
    row.Longitude = String(Number(position.lng.toFixed(7)));
    row.SyntheticRestaurantName ||= row.RestaurantName;

    try {
      const places = await searchGooglePlace({
        apiKey,
        row,
        position,
        radiusMeters: args.radiusMeters
      });
      const match = bestPlace(places, position, usedPlaceIds);
      if (!match) {
        row.GoogleLookupStatus = "NO_GOOGLE_MATCH";
        failed += 1;
      } else {
        const { place, distance } = match;
        row.GooglePlaceID = place.id;
        row.GoogleRestaurantName = place.displayName.text;
        row.RestaurantName = place.displayName.text;
        row.Latitude = String(Number(place.location.latitude.toFixed(7)));
        row.Longitude = String(Number(place.location.longitude.toFixed(7)));
        row.GooglePrimaryType = place.primaryTypeDisplayName?.text ?? "";
        row.GoogleRating = typeof place.rating === "number" ? String(place.rating) : "";
        row.GoogleUserRatingCount = typeof place.userRatingCount === "number" ? String(place.userRatingCount) : "";
        row.GoogleLookupDistanceMeters = String(distance);
        row.GoogleMapsUri = place.googleMapsUri ?? "";
        row.GoogleLookupStatus = "GOOGLE_MATCHED";
        usedPlaceIds.add(place.id);
        updated += 1;
      }
    } catch (error) {
      row.GoogleLookupStatus = error instanceof Error ? error.message : "GOOGLE_LOOKUP_FAILED";
      failed += 1;
    }

    row.GoogleLookupUpdatedAt = new Date().toISOString();
    console.log(`${index + 1}/${parsed.rows.length} ${row.GoogleLookupStatus}: ${row.SyntheticRestaurantName} -> ${row.GoogleRestaurantName || row.RestaurantName}`);
    await sleep(args.delayMs);
  }

  const outputRows = parsed.rows.filter((row) => row.GoogleLookupStatus === "GOOGLE_MATCHED");
  await fs.writeFile(outputPath, stringifyCsv(headers, outputRows));
  console.log(`Wrote ${outputPath}. Kept ${outputRows.length} Google rows. Updated ${updated}, failed ${failed}, processed ${Math.max(0, end - args.start)}.`);
}

await main();
