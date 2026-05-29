# Development Guide

## Prerequisites

Use these versions unless a task specifically requires otherwise:

- Node.js 22 LTS
- npm from the Node.js 22 toolchain

The current lockfile resolves the main project tools to:

| Technology | Resolved Version | Actual Project Usage |
| --- | --- | --- |
| Vite | `8.0.10` | Dev server and production build. |
| React | `19.2.5` | UI runtime. |
| React DOM | `19.2.5` | Browser rendering. |
| TypeScript | `5.9.3` | Type-checking through `tsc -b`. |
| Tailwind CSS | `4.2.4` | Utility CSS through `@import "tailwindcss"`. |
| `@tailwindcss/vite` | `4.2.4` | Vite Tailwind plugin. |
| `@vitejs/plugin-react` | `5.2.0` | Vite React plugin. |
| MapLibre GL | `5.24.0` | Map rendering and markers. |
| Playwright | `1.59.1` | Installed only; no test script, config, or tests are currently wired into the project. |

## Install

```bash
npm install
```

## Environment Variables

Create `.env` from `.env.example`:

```bash
cp .env.example .env
```

Required variables:

| Name | Required | Used By | Description |
| --- | --- | --- | --- |
| `VITE_FOURSQUARE_API_KEY` | Yes | `api/foursquare/places/search.js` | Server-side Foursquare Places bearer token. |
| `VITE_TOMTOM_API_KEY` | Yes | `api/tomtom/traffic/flow-segment.js`, `api/tomtom/search/fuzzy.js`, `api/tomtom/routing/calculate-route.js` | Server-side TomTom API key for traffic, location search, and routing. |
| `VITE_TOMTOM_STYLE_URL` | No | `src/components/MapView.tsx` | Optional client-visible TomTom Map Maker style URL for MapLibre. If omitted, the app uses a public light fallback map style. |
| `VITE_GOOGLE_MAPS_API_KEY` | Yes | `api/google/places/search.js`, `api/google/photos/media.js`, `api/google/routes/compute-route.js` | Preferred Google Maps Platform key name for live Places, Place Photos, and traffic-aware Routes. Restaurant results do not silently fall back when this fails. |
| `GOOGLE_MAPS_API_KEY` / `GOOGLE_API_KEY` | No | Same Google proxy handlers | Accepted aliases for local development and hosting platforms that already use these names. `.env` values take priority over inherited shell variables in local Vite development. |
| `VITE_ENABLE_DEMO_RESTAURANTS` | No | `src/services/restaurantService.ts` | Development-only demo fallback. Defaults to `false`; set to `true` only when intentionally testing UI without Google Places. |

Do not commit `.env` or real credentials. The repository intentionally tracks only `.env.example`.

## Local Startup

The project rule is to bind the development server to port `5173`.

```bash
npm run dev -- --host 0.0.0.0 --port 5173
```

Open:

```text
http://localhost:5173
```

## Build

```bash
npm run build
```

The build command runs TypeScript project references with `tsc -b` and then runs `vite build`.

## Preview Production Build

```bash
npm run preview -- --host 0.0.0.0 --port 5173
```

## Local API Behavior

During local Vite development, `vite.config.ts` installs middleware that routes these local paths to the same handler files used by Vercel:

- `/api/foursquare/places/search`
- `/api/open-meteo/forecast`
- `/api/tomtom/traffic/flow-segment`
- `/api/tomtom/search/fuzzy`
- `/api/tomtom/routing/calculate-route`
- `/api/google/places/search`
- `/api/google/photos/media`
- `/api/google/routes/compute-route`

This keeps API keys server-side while letting the frontend call same-origin paths.

## Common Troubleshooting

### The map is blank

The app falls back to a public light map style when `VITE_TOMTOM_STYLE_URL` is missing. If the map is still blank, check browser network errors for blocked style or tile requests, then add a TomTom Map Maker style URL to `.env` and restart the dev server.

### Restaurants do not load

Check `VITE_GOOGLE_MAPS_API_KEY` or its aliases, billing, key restrictions, and that Places API New is enabled. Outside Auckland, the app shows `Google Places unavailable` instead of silently showing fake restaurants. In Auckland, Google failure falls back to the clearly labeled synthetic Auckland restaurant dataset in `public/data/auckland-restaurants-synthetic.csv`.

If the UI shows `API_KEY_INVALID`, the request reached Google and Google rejected the key. Replace the local value with a valid Maps Platform key, then restart Vite. If it shows `GOOGLE_MAPS_API_KEY_MISSING` or `GOOGLE_MAPS_API_KEY_INVALID_LOCAL_VALUE`, the local environment is missing a key or still contains a placeholder.

### Traffic shows as moderate or unavailable

If `VITE_GOOGLE_MAPS_API_KEY` is set, selected-restaurant routes use Google Routes with traffic-aware duration first. If Google routing fails, the app falls back to TomTom Routing.

### Weather is unavailable

Open-Meteo does not require an API key. Check network connectivity and the `/api/open-meteo/forecast` response.

## Validation Workflow

Use the smallest relevant validation first:

- Documentation-only changes: `npm run build`.
- API handler changes: `npm run build`, then manually call the changed `/api/...` route through the dev server.
- UI changes: `npm run build`, then run the dev server and inspect desktop and mobile layouts.

There is currently no configured lint command or automated test command in `package.json`.

## Auckland Google Enrichment

The Auckland fallback dataset is synthetic and can contain repeated placeholder names. When a valid Google Maps Platform key is available, enrich it from Google Places:

```bash
npm run enrich:auckland:google
```

The script reads `.env.local` or `.env`, uses `VITE_GOOGLE_MAPS_API_KEY` / `GOOGLE_MAPS_API_KEY` / `GOOGLE_API_KEY`, computes each synthetic row's stable coordinate, calls Google Places Text Search near that coordinate, and writes Google place name, place id, coordinates, rating, rating count, and Maps URI into `public/data/auckland-restaurants-google-enriched.csv`. The app loads that enriched file first for Auckland so normal browsing does not repeatedly call Google Places. If the enriched file is absent, the app falls back to live Google Places, then to the clearly labeled synthetic dataset when Google is unavailable.

For a smaller quota-safe batch:

```bash
npm run enrich:auckland:google -- --limit 50 --output /private/tmp/auckland-enriched.csv
```

## Coding Style

- Keep the existing Vite, React, TypeScript, and Tailwind structure.
- Prefer simple explicit code over new abstractions.
- Do not add dependencies unless the task clearly needs them.
- Keep frontend UI light-themed unless a task explicitly requests otherwise.
- Update docs when setup, usage, API, behavior, architecture, or environment variables change.
