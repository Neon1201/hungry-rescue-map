import { handleCorsPreflight, readJsonBody, requirePostMethod, sendUpstreamResponse } from "../../../server/apiProxy.js";
import { getGoogleMapsApiKey, getGoogleMapsApiKeyError } from "../../../server/googleApiKey.js";

const GOOGLE_PLACES_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const GOOGLE_PLACES_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.location",
  "places.primaryTypeDisplayName",
  "places.primaryType",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri"
].join(",");

export default async function handler(request, response) {
  if (handleCorsPreflight(request, response) || !requirePostMethod(request, response)) {
    return;
  }

  const configError = getGoogleMapsApiKeyError();
  if (configError) {
    response.status(500).json({
      error: {
        code: 500,
        message: configError.message,
        status: "FAILED_PRECONDITION",
        details: [{ reason: configError.code }]
      }
    });
    return;
  }

  try {
    const apiKey = getGoogleMapsApiKey();
    const body = await readJsonBody(request);
    const upstreamResponse = await fetch(GOOGLE_PLACES_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": GOOGLE_PLACES_FIELD_MASK
      },
      body: JSON.stringify(body)
    });

    await sendUpstreamResponse(response, upstreamResponse);
  } catch {
    response.status(502).json({ error: "Failed to reach Google Places" });
  }
}
