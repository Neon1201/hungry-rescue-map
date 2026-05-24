import {
  copySearchParams,
  handleCorsPreflight,
  requireGetMethod,
  resolveRequestUrl,
  sendUpstreamResponse
} from "../../../server/apiProxy.js";

const TOMTOM_FUZZY_SEARCH_BASE_URL = "https://api.tomtom.com/search/2/search/";

function getTomTomApiKey() {
  return process.env.VITE_TOMTOM_API_KEY;
}

export default async function handler(request, response) {
  if (handleCorsPreflight(request, response) || !requireGetMethod(request, response)) {
    return;
  }

  const apiKey = getTomTomApiKey();
  if (!apiKey) {
    response.status(500).json({ error: "TomTom API key is not configured" });
    return;
  }

  const incomingUrl = resolveRequestUrl(request);
  const query = incomingUrl.searchParams.get("query")?.trim();
  if (!query) {
    response.status(400).json({ error: "Missing query" });
    return;
  }

  const encodedQuery = encodeURIComponent(query);
  const upstreamUrl = new URL(`${TOMTOM_FUZZY_SEARCH_BASE_URL}${encodedQuery}.json`);
  copySearchParams(incomingUrl, upstreamUrl);
  upstreamUrl.searchParams.delete("query");
  upstreamUrl.searchParams.set("key", apiKey);

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json"
      }
    });

    await sendUpstreamResponse(response, upstreamResponse);
  } catch {
    response.status(502).json({ error: "Failed to reach TomTom Search" });
  }
}
