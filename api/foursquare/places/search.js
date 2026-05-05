import {
  copySearchParams,
  handleCorsPreflight,
  requireGetMethod,
  resolveRequestUrl,
  sendUpstreamResponse
} from "../../../server/apiProxy.js";

const FOURSQUARE_API_VERSION = "2025-06-17";
const FOURSQUARE_SEARCH_URL = "https://places-api.foursquare.com/places/search";

function getFoursquareApiKey() {
  return process.env.VITE_FOURSQUARE_API_KEY;
}

export default async function handler(request, response) {
  if (handleCorsPreflight(request, response) || !requireGetMethod(request, response)) {
    return;
  }

  const apiKey = getFoursquareApiKey();
  if (!apiKey) {
    response.status(500).json({ error: "Foursquare API key is not configured" });
    return;
  }

  const incomingUrl = resolveRequestUrl(request);
  const upstreamUrl = new URL(FOURSQUARE_SEARCH_URL);
  copySearchParams(incomingUrl, upstreamUrl);

  try {
    // Keep the API key on the server while preserving the client query contract.
    const upstreamResponse = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
        "X-Places-Api-Version": FOURSQUARE_API_VERSION
      }
    });

    await sendUpstreamResponse(response, upstreamResponse);
  } catch {
    response.status(502).json({ error: "Failed to reach Foursquare" });
  }
}
