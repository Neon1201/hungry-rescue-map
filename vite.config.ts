import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

declare const process: {
  cwd: () => string;
  env: Record<string, string | undefined>;
};

type LocalApiResponse = {
  statusCode: number;
  setHeader: (key: string, value: string) => void;
  status: (code: number) => LocalApiResponse;
  json: (value: unknown) => void;
  send: (value: string) => void;
  end: (value?: string) => void;
};

type LocalApiHandler = (request: unknown, response: LocalApiResponse) => Promise<void>;

const FOURSQUARE_SEARCH_ROUTE = "/api/foursquare/places/search";
const OPEN_METEO_FORECAST_ROUTE = "/api/open-meteo/forecast";
const TOMTOM_FLOW_ROUTE = "/api/tomtom/traffic/flow-segment";
const TOMTOM_FUZZY_SEARCH_ROUTE = "/api/tomtom/search/fuzzy";
const TOMTOM_ROUTING_ROUTE = "/api/tomtom/routing/calculate-route";
const GOOGLE_PLACES_SEARCH_ROUTE = "/api/google/places/search";
const GOOGLE_PHOTOS_MEDIA_ROUTE = "/api/google/photos/media";
const GOOGLE_ROUTES_ROUTE = "/api/google/routes/compute-route";

const LOCAL_API_HANDLERS: Record<string, string> = {
  [FOURSQUARE_SEARCH_ROUTE]: "api/foursquare/places/search.js",
  [OPEN_METEO_FORECAST_ROUTE]: "api/open-meteo/forecast.js",
  [TOMTOM_FLOW_ROUTE]: "api/tomtom/traffic/flow-segment.js",
  [TOMTOM_FUZZY_SEARCH_ROUTE]: "api/tomtom/search/fuzzy.js",
  [TOMTOM_ROUTING_ROUTE]: "api/tomtom/routing/calculate-route.js",
  [GOOGLE_PLACES_SEARCH_ROUTE]: "api/google/places/search.js",
  [GOOGLE_PHOTOS_MEDIA_ROUTE]: "api/google/photos/media.js",
  [GOOGLE_ROUTES_ROUTE]: "api/google/routes/compute-route.js"
};

function pickEnvValue(env: Record<string, string | undefined>, names: string[]): string | undefined {
  for (const name of names) {
    const value = env[name]?.trim();
    if (value) {
      return value;
    }
  }

  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) {
      return value;
    }
  }

  return undefined;
}

function createLocalApiResponse(response: {
  statusCode: number;
  setHeader: (key: string, value: string) => void;
  end: (value?: string) => void;
}): LocalApiResponse {
  return {
    get statusCode() {
      return response.statusCode;
    },
    set statusCode(code: number) {
      response.statusCode = code;
    },
    setHeader(key, value) {
      response.setHeader(key, value);
    },
    status(code) {
      response.statusCode = code;
      return this;
    },
    json(value) {
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(value));
    },
    send(value) {
      response.end(value);
    },
    end(value = "") {
      response.end(value);
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  process.env.VITE_FOURSQUARE_API_KEY = pickEnvValue(env, ["VITE_FOURSQUARE_API_KEY"]) ?? "";
  process.env.VITE_TOMTOM_API_KEY = pickEnvValue(env, ["VITE_TOMTOM_API_KEY", "TOMTOM_API_KEY"]) ?? "";
  process.env.VITE_GOOGLE_MAPS_API_KEY =
    pickEnvValue(env, ["VITE_GOOGLE_MAPS_API_KEY", "GOOGLE_MAPS_API_KEY", "GOOGLE_API_KEY"]) ?? "";

  return {
    plugins: [
      {
        name: "local-foursquare-api",
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            const requestUrl = (request as { url?: string }).url;
            const route = Object.keys(LOCAL_API_HANDLERS).find((apiRoute) => requestUrl?.startsWith(apiRoute));
            if (!route) {
              next();
              return;
            }

            // Reuse production Vercel handlers during local Vite development.
            const rootPath = process.cwd().replace(/\\/g, "/");
            const filePrefix = rootPath.startsWith("/") ? "file://" : "file:///";
            const handlerUrl = `${filePrefix}${rootPath}/${LOCAL_API_HANDLERS[route]}`;
            const { default: handler } = (await import(handlerUrl)) as { default: LocalApiHandler };
            await handler(request, createLocalApiResponse(response));
          });
        }
      },
      react(),
      tailwindcss()
    ],
    server: {
      port: 5173
    },
    build: {
      chunkSizeWarningLimit: 1100
    }
  };
});
