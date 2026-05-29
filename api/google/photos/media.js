import { handleCorsPreflight, requireGetMethod, resolveRequestUrl } from "../../../server/apiProxy.js";
import { getGoogleMapsApiKey, getGoogleMapsApiKeyError } from "../../../server/googleApiKey.js";

export default async function handler(request, response) {
  if (handleCorsPreflight(request, response) || !requireGetMethod(request, response)) {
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

  const apiKey = getGoogleMapsApiKey();
  const incomingUrl = resolveRequestUrl(request);
  const name = incomingUrl.searchParams.get("name")?.trim();
  const maxWidthPx = incomingUrl.searchParams.get("maxWidthPx")?.trim() ?? "640";
  if (!name) {
    response.status(400).json({ error: "Missing photo name" });
    return;
  }

  const upstreamUrl = new URL(`https://places.googleapis.com/v1/${name}/media`);
  upstreamUrl.searchParams.set("maxWidthPx", maxWidthPx);
  upstreamUrl.searchParams.set("key", apiKey);
  upstreamUrl.searchParams.set("skipHttpRedirect", "true");

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json"
      }
    });
    const data = await upstreamResponse.json();
    const photoUri = data.photoUri;
    if (!upstreamResponse.ok || typeof photoUri !== "string") {
      response.status(upstreamResponse.status).json(data);
      return;
    }

    response.setHeader("Location", photoUri);
    response.status(302).end();
  } catch {
    response.status(502).json({ error: "Failed to reach Google Place Photos" });
  }
}
