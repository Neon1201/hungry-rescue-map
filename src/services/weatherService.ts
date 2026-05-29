import type { Coordinates } from "../types";

export type WeatherCondition = "clear" | "cloudy" | "drizzle" | "rain" | "thunderstorm";

export type WeatherSnapshot = {
  temperatureC: number;
  summary: string;
  weatherCode: number;
  condition: WeatherCondition;
  sunriseAt?: string;
  sunsetAt?: string;
};

type OpenMeteoCurrent = {
  temperature_2m?: number | null;
  weather_code?: number | null;
};

type OpenMeteoResponse = {
  current?: OpenMeteoCurrent;
  daily?: {
    sunrise?: Array<string | null>;
    sunset?: Array<string | null>;
  };
  utc_offset_seconds?: number;
};

function weatherSummary(code: number): string {
  switch (code) {
    case 0:
      return "Clear sky";
    case 1:
    case 2:
    case 3:
      return "Partly cloudy";
    case 45:
    case 48:
      return "Foggy";
    case 51:
    case 53:
    case 55:
    case 56:
    case 57:
      return "Drizzle";
    case 61:
    case 63:
    case 65:
    case 66:
    case 67:
      return "Rain";
    case 71:
    case 73:
    case 75:
    case 77:
      return "Snow";
    case 80:
    case 81:
    case 82:
      return "Rain showers";
    case 85:
    case 86:
      return "Snow showers";
    case 95:
    case 96:
    case 99:
      return "Thunderstorm";
    default:
      return "Variable weather";
  }
}

function weatherCondition(code: number): WeatherCondition {
  // Keep animation groups broader than summaries so the overlay stays calm and readable.
  switch (code) {
    case 0:
      return "clear";
    case 1:
    case 2:
    case 3:
      return "cloudy";
    case 45:
    case 48:
      return "cloudy";
    case 51:
    case 53:
    case 55:
    case 56:
    case 57:
      return "drizzle";
    case 61:
    case 63:
    case 65:
    case 66:
    case 67:
    case 80:
    case 81:
    case 82:
      return "rain";
    case 71:
    case 73:
    case 75:
    case 77:
    case 85:
    case 86:
      return "cloudy";
    case 95:
    case 96:
    case 99:
      return "thunderstorm";
    default:
      return "cloudy";
  }
}

export async function fetchCurrentWeather(center: Coordinates): Promise<WeatherSnapshot> {
  const url = new URL("/api/open-meteo/forecast", window.location.origin);
  url.searchParams.set("latitude", String(center.lat));
  url.searchParams.set("longitude", String(center.lng));
  url.searchParams.set("current", "temperature_2m,weather_code");
  url.searchParams.set("daily", "sunrise,sunset");
  url.searchParams.set("timezone", "auto");

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Open-Meteo request failed: ${response.status}`);
  }

  const data = (await response.json()) as OpenMeteoResponse;
  if (!data.current) {
    throw new Error("Open-Meteo missing current weather");
  }

  const temperature = data.current.temperature_2m;
  const weatherCode = data.current.weather_code;
  if (typeof temperature !== "number" || typeof weatherCode !== "number") {
    throw new Error("Open-Meteo returned invalid current weather");
  }

  return {
    temperatureC: Math.round(temperature),
    summary: weatherSummary(weatherCode),
    weatherCode,
    condition: weatherCondition(weatherCode),
    sunriseAt: localDateTimeToIso(data.daily?.sunrise?.[0], data.utc_offset_seconds),
    sunsetAt: localDateTimeToIso(data.daily?.sunset?.[0], data.utc_offset_seconds)
  };
}

function localDateTimeToIso(value: string | null | undefined, utcOffsetSeconds = 0): string | undefined {
  if (!value) {
    return undefined;
  }

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) {
    return undefined;
  }

  const [, year, month, day, hour, minute] = match;
  const utcMs =
    Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)) -
    utcOffsetSeconds * 1000;
  return new Date(utcMs).toISOString();
}
