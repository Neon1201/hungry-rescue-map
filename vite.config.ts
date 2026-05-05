import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const FOURSQUARE_API_VERSION = "2025-06-17";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      proxy: {
        "/api/foursquare": {
          target: "https://places-api.foursquare.com",
          changeOrigin: true,
          secure: true,
          rewrite: (path) => path.replace(/^\/api\/foursquare/, ""),
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${env.VITE_FOURSQUARE_API_KEY ?? ""}`,
            "X-Places-Api-Version": FOURSQUARE_API_VERSION
          }
        }
      }
    },
    build: {
      chunkSizeWarningLimit: 1100
    }
  };
});
