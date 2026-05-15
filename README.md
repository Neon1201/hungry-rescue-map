# Hungry Rescue Map

Hungry Rescue Map is a React and Vite web app for exploring nearby restaurants and estimating how busy they are right now. It combines live restaurant search, weather, traffic, and a rule-based wait-time model to help users decide whether to order now or wait.

## What It Shows

- Nearby open restaurants around the user's current or selected location.
- Current busyness level: `low`, `medium`, or `high`.
- Estimated wait-time range in minutes.
- Estimated number of orders ahead.
- Recommended ordering timing.
- Weather and traffic context that influences the prediction.

## Tech Stack

- Node.js 22 LTS
- Vite 8
- React 19.2
- TypeScript 5.9
- Tailwind CSS 4.2
- MapLibre GL for map rendering
- Foursquare Places API for restaurant search
- Open-Meteo for weather
- TomTom Traffic API for traffic flow and TomTom Map Maker style tiles
- Vercel-style serverless API handlers for upstream API proxying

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
```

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

## Current Implementation Notes

The original product notes mention OpenStreetMap and Overpass as possible data sources. The current codebase uses MapLibre with a TomTom style URL for map rendering and Foursquare Places for restaurant search. If those providers change, update `src/components/MapView.tsx`, `src/services/restaurantService.ts`, the API handlers under `api/`, and the relevant docs together.

## Validation

Before handing off a change, run the smallest relevant validation. For documentation-only changes, at minimum run:

```bash
npm run build
```

For UI or API changes, also start the app and perform a lightweight browser sanity check on `http://localhost:5173`.
