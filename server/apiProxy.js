export function resolveRequestUrl(request) {
  return new URL(request.url, `https://${request.headers.host ?? "localhost"}`);
}

export function copySearchParams(fromUrl, toUrl) {
  fromUrl.searchParams.forEach((value, key) => {
    toUrl.searchParams.append(key, value);
  });
}

export function handleCorsPreflight(request, response) {
  if (request.method !== "OPTIONS") {
    return false;
  }

  response.setHeader("Allow", "GET, OPTIONS");
  response.status(204).end();
  return true;
}

export function requireGetMethod(request, response) {
  if (request.method === "GET") {
    return true;
  }

  response.setHeader("Allow", "GET, OPTIONS");
  response.status(405).json({ error: "Method not allowed" });
  return false;
}

export async function sendUpstreamResponse(response, upstreamResponse) {
  const contentType = upstreamResponse.headers.get("content-type") ?? "application/json";
  const body = await upstreamResponse.text();

  response.setHeader("Content-Type", contentType);
  response.status(upstreamResponse.status).send(body);
}
