import {
  handleCorsPreflight,
  requireGetMethod,
  resolveRequestUrl,
  sendUpstreamResponse
} from "../../../server/apiProxy.js";

const TOMTOM_ROUTING_BASE_URL = "https://api.tomtom.com/routing/1/calculateRoute/";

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
  const origin = incomingUrl.searchParams.get("origin")?.trim();
  const destination = incomingUrl.searchParams.get("destination")?.trim();

  if (!origin || !destination) {
    response.status(400).json({ error: "Missing origin or destination" });
    return;
  }

  const routePath = `${origin}:${destination}`;
  const upstreamUrl = new URL(`${TOMTOM_ROUTING_BASE_URL}${routePath}/json`);

  incomingUrl.searchParams.forEach((value, key) => {
    if (key !== "origin" && key !== "destination") {
      upstreamUrl.searchParams.append(key, value);
    }
  });

  upstreamUrl.searchParams.set("key", apiKey);

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json"
      }
    });

    await sendUpstreamResponse(response, upstreamResponse);
  } catch {
    response.status(502).json({ error: "Failed to reach TomTom Routing" });
  }
}
