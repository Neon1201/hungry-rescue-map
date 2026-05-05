import {
  copySearchParams,
  handleCorsPreflight,
  requireGetMethod,
  resolveRequestUrl,
  sendUpstreamResponse
} from "../../../server/apiProxy.js";

const TOMTOM_FLOW_URL = "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json";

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
  const upstreamUrl = new URL(TOMTOM_FLOW_URL);
  copySearchParams(incomingUrl, upstreamUrl);
  upstreamUrl.searchParams.set("key", apiKey);

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json"
      }
    });

    await sendUpstreamResponse(response, upstreamResponse);
  } catch {
    response.status(502).json({ error: "Failed to reach TomTom Traffic" });
  }
}
