const FOURSQUARE_API_VERSION = "2025-06-17";
const FOURSQUARE_SEARCH_URL = "https://places-api.foursquare.com/places/search";

function getFoursquareApiKey() {
  return process.env.VITE_FOURSQUARE_API_KEY;
}

export default async function handler(request, response) {
  if (request.method === "OPTIONS") {
    response.setHeader("Allow", "GET, OPTIONS");
    response.status(204).end();
    return;
  }

  if (request.method !== "GET") {
    response.setHeader("Allow", "GET, OPTIONS");
    response.status(405).json({ error: "Method not allowed" });
    return;
  }

  const apiKey = getFoursquareApiKey();
  if (!apiKey) {
    response.status(500).json({ error: "Foursquare API key is not configured" });
    return;
  }

  const incomingUrl = new URL(request.url, `https://${request.headers.host ?? "localhost"}`);
  const upstreamUrl = new URL(FOURSQUARE_SEARCH_URL);

  incomingUrl.searchParams.forEach((value, key) => {
    upstreamUrl.searchParams.append(key, value);
  });

  try {
    // Keep the API key on the server while preserving the client query contract.
    const upstreamResponse = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
        "X-Places-Api-Version": FOURSQUARE_API_VERSION
      }
    });

    const contentType = upstreamResponse.headers.get("content-type") ?? "application/json";
    const body = await upstreamResponse.text();

    response.setHeader("Content-Type", contentType);
    response.status(upstreamResponse.status).send(body);
  } catch {
    response.status(502).json({ error: "Failed to reach Foursquare" });
  }
}
