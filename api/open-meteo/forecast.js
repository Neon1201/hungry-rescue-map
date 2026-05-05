import {
  copySearchParams,
  handleCorsPreflight,
  requireGetMethod,
  resolveRequestUrl,
  sendUpstreamResponse
} from "../../server/apiProxy.js";

const OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

export default async function handler(request, response) {
  if (handleCorsPreflight(request, response) || !requireGetMethod(request, response)) {
    return;
  }

  const incomingUrl = resolveRequestUrl(request);
  const upstreamUrl = new URL(OPEN_METEO_FORECAST_URL);
  copySearchParams(incomingUrl, upstreamUrl);

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json"
      }
    });

    await sendUpstreamResponse(response, upstreamResponse);
  } catch {
    response.status(502).json({ error: "Failed to reach Open-Meteo" });
  }
}
