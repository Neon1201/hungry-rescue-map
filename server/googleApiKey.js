const GOOGLE_KEY_NAMES = ["VITE_GOOGLE_MAPS_API_KEY", "GOOGLE_MAPS_API_KEY", "GOOGLE_API_KEY"];

function looksLikePlaceholder(value) {
  return /^(your_|replace_|placeholder|changeme|api[_-]?key)/i.test(value);
}

export function getGoogleMapsApiKey() {
  for (const name of GOOGLE_KEY_NAMES) {
    const value = process.env[name]?.trim();
    if (value) {
      return value;
    }
  }

  return undefined;
}

export function getGoogleMapsApiKeyError() {
  const key = getGoogleMapsApiKey();
  if (!key) {
    return {
      code: "GOOGLE_MAPS_API_KEY_MISSING",
      message: `Google Maps API key is not configured. Set one of: ${GOOGLE_KEY_NAMES.join(", ")}.`
    };
  }

  if (looksLikePlaceholder(key) || !key.startsWith("AIza")) {
    return {
      code: "GOOGLE_MAPS_API_KEY_INVALID_LOCAL_VALUE",
      message: "Google Maps API key looks like a placeholder or malformed local value."
    };
  }

  return undefined;
}
