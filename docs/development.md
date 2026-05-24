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
| `VITE_TOMTOM_STYLE_URL` | Yes | `src/components/MapView.tsx` | Client-visible TomTom Map Maker style URL for MapLibre. |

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

This keeps API keys server-side while letting the frontend call same-origin paths.

## Common Troubleshooting

### The map shows `Missing VITE_TOMTOM_STYLE_URL`

Add `VITE_TOMTOM_STYLE_URL` to `.env`, then restart the dev server.

### Restaurants do not load

Check that `VITE_FOURSQUARE_API_KEY` is set and valid. The frontend logs `Failed to load Foursquare restaurants` when the upstream request fails.

### Traffic shows as moderate or unavailable

Check that `VITE_TOMTOM_API_KEY` is set and valid. If traffic fetch fails, the app falls back to a moderate traffic label and keeps the UI usable.

### Weather is unavailable

Open-Meteo does not require an API key. Check network connectivity and the `/api/open-meteo/forecast` response.

## Validation Workflow

Use the smallest relevant validation first:

- Documentation-only changes: `npm run build`.
- API handler changes: `npm run build`, then manually call the changed `/api/...` route through the dev server.
- UI changes: `npm run build`, then run the dev server and inspect desktop and mobile layouts.

There is currently no configured lint command or automated test command in `package.json`.

## Coding Style

- Keep the existing Vite, React, TypeScript, and Tailwind structure.
- Prefer simple explicit code over new abstractions.
- Do not add dependencies unless the task clearly needs them.
- Keep frontend UI light-themed unless a task explicitly requests otherwise.
- Update docs when setup, usage, API, behavior, architecture, or environment variables change.
