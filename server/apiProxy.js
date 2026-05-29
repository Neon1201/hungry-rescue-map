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

  response.setHeader("Allow", "GET, POST, OPTIONS");
  response.status(204).end();
  return true;
}

export function requirePostMethod(request, response) {
  if (request.method === "POST") {
    return true;
  }

  response.setHeader("Allow", "POST, OPTIONS");
  response.status(405).json({ error: "Method not allowed" });
  return false;
}

export async function readJsonBody(request) {
  if (request.body && typeof request.body === "object") {
    return request.body;
  }

  const chunks = [];
  for await (const chunk of request) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }

  const rawBody = Buffer.concat(chunks).toString("utf8");
  return rawBody ? JSON.parse(rawBody) : {};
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
