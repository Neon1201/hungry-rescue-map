# Hungry Rescue Map

Hungry Rescue Map is a React and Vite web app for exploring Auckland restaurants and estimating how busy they are right now. It combines Google-enriched restaurant data, weather, traffic-aware routing, and a rule-based wait-time model to help users decide whether to order now or wait.

## What It Shows

- Nearby or full-map Auckland restaurants around the user's selected location.
- Current busyness level: `low`, `medium`, or `high`.
- Estimated wait-time range in minutes.
- Estimated number of orders ahead.
- Recommended ordering timing.
- Weather, day/night state, selected-route traffic, 2D dots, and 3D demand towers.

## Tech Stack

- Node.js 22 LTS as the local runtime target
- Vite 8.0.10
- React and React DOM 19.2.5
- TypeScript 5.9.3
- Tailwind CSS 4.2.4 with `@tailwindcss/vite`
- MapLibre GL 5.24.0 for map rendering
- Google Places API New for live restaurant search and one-time Auckland enrichment
- Local Auckland Google-enriched CSV cache for normal low-cost browsing
- Open-Meteo for weather
- Google Routes API first, with TomTom Routing fallback
- TomTom Map Maker style tiles, with a public fallback map style
- Vercel-style serverless API handlers for upstream API proxying

Playwright 1.59.1 is installed as a development dependency, but the project does not currently include Playwright test scripts, configuration, or test files.

## Quick Start

1. Install dependencies:

```bash
npm install
```

2. Create local environment variables:

```bash
cp .env.example .env
```

3. Fill in `.env`:

```bash
VITE_FOURSQUARE_API_KEY=your_foursquare_places_api_key
VITE_TOMTOM_API_KEY=your_tomtom_api_key
VITE_TOMTOM_STYLE_URL=your_tomtom_map_maker_style_url
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_platform_api_key
VITE_ENABLE_DEMO_RESTAURANTS=false
```

For the current Auckland submission, the app can run with the committed local dataset in `public/data/auckland-restaurants-google-enriched.csv`. A Google key is still recommended for live Places and traffic-aware Google Routes. Do not commit `.env` or real credentials.

4. Start the local dev server on the required port:

```bash
npm run dev -- --host 0.0.0.0 --port 5173
```

5. Open the app:

```text
http://localhost:5173
```

## Available Scripts

- `npm run dev`: start the Vite development server.
- `npm run build`: type-check the project and create a production build.
- `npm run enrich:auckland:google`: regenerate the Auckland Google-enriched local CSV from a valid Google Maps Platform key.
- `npm run preview`: preview the production build locally.

## Documentation

- [Product Guide](docs/product.md)
- [Development Guide](docs/development.md)
- [Architecture](docs/architecture.md)
- [API Reference](docs/api.md)
- [Prediction Model](docs/prediction-model.md)
- [UI Guide](docs/ui.md)
- [Deployment Guide](docs/deployment.md)
- [Roadmap](docs/roadmap.md)
- [Full Build Explanation](docs/project-build-explanation.md)

## Current Implementation Notes

The current codebase uses MapLibre with a TomTom style URL for map rendering. Restaurant data is loaded in this order: Auckland Google-enriched cache, live Google Places, then clearly labeled Auckland synthetic fallback when Google is unavailable. Google does not provide live restaurant order queues, so orders ahead and wait time are predictions.

The app intentionally does not show global traffic for every road. It only draws the route between the selected location and selected restaurant. Gray dashed connectors link the exact location/restaurant points to the road route endpoints.

## Validation

Before handing off a change, run the smallest relevant validation. For documentation-only changes, at minimum run:

```bash
npm run build
```

For UI or API changes, also start the app and perform a lightweight browser sanity check on `http://localhost:5173`.
