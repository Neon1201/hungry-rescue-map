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
  process.env.VITE_FOURSQUARE_API_KEY ??= env.VITE_FOURSQUARE_API_KEY;

  return {
    plugins: [
      {
        name: "local-foursquare-api",
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            const requestUrl = (request as { url?: string }).url;
            if (!requestUrl?.startsWith(FOURSQUARE_SEARCH_ROUTE)) {
              next();
              return;
            }

            // Reuse the production Vercel handler during local Vite development.
            const rootPath = process.cwd().replace(/\\/g, "/");
            const filePrefix = rootPath.startsWith("/") ? "file://" : "file:///";
            const handlerUrl = `${filePrefix}${rootPath}/api/foursquare/places/search.js`;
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
