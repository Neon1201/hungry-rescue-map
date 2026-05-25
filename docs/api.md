# API Reference

## Overview

The app uses same-origin API routes as thin proxies to third-party providers. This keeps provider-specific authentication out of most frontend code and gives local development the same request shape as production.

## Routes

### `GET /api/foursquare/places/search`

Proxies to Foursquare Places Search.

Implementation: `api/foursquare/places/search.js`

Required environment variable: `VITE_FOURSQUARE_API_KEY`

Common query parameters sent by `src/services/restaurantService.ts`:

| Parameter | Example | Description |
| --- | --- | --- |
| `query` | `restaurant` | Search term. |
| `ll` | `37.7749,-122.4194` | Latitude and longitude. |
| `radius` | `3000` | Search radius in meters. |
| `limit` | `30` | Maximum results. |
| `fields` | `fsq_place_id,name,latitude,longitude,categories,distance` | Requested response fields. |
| `sort` | `DISTANCE` | Result ordering. |
| `open_now` | `true` | Limit to currently open venues. |

The handler adds:

- `Authorization: Bearer <VITE_FOURSQUARE_API_KEY>`
- `X-Places-Api-Version: 2025-06-17`

Image note:

- Restaurant card images are not fetched from Foursquare.
- The frontend uses category-based placeholder image URLs from `src/services/categoryImagePool.ts`.
- URL selection is deterministic per restaurant id (hash -> `lock`) to reduce duplicate images in the same list.

### `GET /api/open-meteo/forecast`

Proxies to Open-Meteo Forecast.

Implementation: `api/open-meteo/forecast.js`

Required environment variable: none

Common query parameters sent by `src/services/weatherService.ts`:

| Parameter | Example | Description |
| --- | --- | --- |
| `latitude` | `37.7749` | Latitude. |
| `longitude` | `-122.4194` | Longitude. |
| `current` | `temperature_2m,weather_code` | Current weather fields. |

### `GET /api/tomtom/traffic/flow-segment`

Proxies to TomTom Traffic Flow Segment Data.

Implementation: `api/tomtom/traffic/flow-segment.js`

Required environment variable: `VITE_TOMTOM_API_KEY`

Common query parameters sent by `src/services/trafficService.ts`:

| Parameter | Example | Description |
| --- | --- | --- |
| `point` | `37.7749,-122.4194` | Latitude and longitude. |
| `unit` | `kmph` | Speed unit. |

The handler adds `key=<VITE_TOMTOM_API_KEY>` to the upstream request.

### `GET /api/tomtom/search/fuzzy`

Proxies to TomTom Fuzzy Search.

Implementation: `api/tomtom/search/fuzzy.js`

Required environment variable: `VITE_TOMTOM_API_KEY`

Common query parameters sent by `src/services/locationSearchService.ts`:

| Parameter | Example | Description |
| --- | --- | --- |
| `query` | `Times Square` | Place or address keyword. |
| `lat` | `37.7749` | Center latitude for nearby relevance. |
| `lon` | `-122.4194` | Center longitude for nearby relevance. |
| `limit` | `6` | Maximum autocomplete suggestions. |
| `language` | `en-US` | Preferred localization for result text. |

The handler maps `query` into TomTom path format and appends `key=<VITE_TOMTOM_API_KEY>`.

### `GET /api/tomtom/routing/calculate-route`

Proxies to TomTom Routing Calculate Route.

Implementation: `api/tomtom/routing/calculate-route.js`

Required environment variable: `VITE_TOMTOM_API_KEY`

Common query parameters sent by `src/services/routingService.ts`:

| Parameter | Example | Description |
| --- | --- | --- |
| `origin` | `37.7749,-122.4194` | Start latitude and longitude. |
| `destination` | `37.7840,-122.4089` | Destination latitude and longitude. |
| `routeType` | `fastest` | Routing strategy. |
| `traffic` | `true` | Enables traffic-aware route calculation. |

The handler maps `origin` + `destination` into TomTom path format and appends `key=<VITE_TOMTOM_API_KEY>`.

## Supported Methods

All handlers support:

- `GET`
- `OPTIONS` for preflight responses

Unsupported methods return `405` with:

```json
{ "error": "Method not allowed" }
```

## Shared Handler Behavior

`server/apiProxy.js` provides shared helpers:

- `resolveRequestUrl`: resolves a request URL against the incoming host.
- `copySearchParams`: forwards all incoming query parameters to the upstream URL.
- `handleCorsPreflight`: handles `OPTIONS` requests with `204`.
- `requireGetMethod`: rejects non-GET methods.
- `sendUpstreamResponse`: forwards upstream status, content type, and body.

## Local Development

`vite.config.ts` maps the API routes above to their handler files using Vite middleware. This means the frontend can call `/api/...` in local development without a separate backend server.

## Production Deployment

On Vercel, the files under `api/` are deployed as serverless functions. Configure the same environment variables in the Vercel project settings.

## Security Notes

- Do not expose Foursquare or TomTom Traffic API keys in source control.
- `VITE_TOMTOM_STYLE_URL` is visible to the browser by design; treat it as a public style URL, not a secret.
- If adding a provider that requires a secret, add a server-side API handler instead of calling it directly from React.
