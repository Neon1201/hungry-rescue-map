# Architecture

## High-Level Shape

Hungry Rescue Map is a client-first Vite application with small same-origin API proxy handlers. The browser owns UI state, geolocation, map interactions, location search, and prediction rendering. Serverless handlers keep third-party API credentials out of browser requests where possible.

The implemented frontend stack is Vite 8.0.10, React 19.2.5, TypeScript 5.9.3, Tailwind CSS 4.2.4, and MapLibre GL 5.24.0.

```text
Browser
  -> React app in src/
  -> Same-origin /api/... requests
  -> Local Vite middleware in development
  -> Vercel serverless handlers in production
  -> Third-party providers
```

## Main Runtime Flow

1. `src/main.tsx` mounts the React app.
2. `src/App.tsx` initializes location state and tries browser geolocation.
3. Restaurant and weather effects run whenever the map center changes.
4. Route effect runs only when both a delivery location and selected restaurant exist.
5. `src/services/*` modules call same-origin API routes or build predictions.
6. `src/App.tsx` combines restaurants with predictions and selected-route summary state.
7. `src/components/MapView.tsx` renders the map, click-selected delivery marker, 3D restaurant bars, route line, and 2D/3D controls.
8. `src/components/RestaurantSheet.tsx` renders selectable restaurant cards.
9. Weather and traffic context is displayed as supporting UI.

## Source Structure

| Path | Responsibility |
| --- | --- |
| `src/main.tsx` | React entry point and global CSS imports. |
| `src/App.tsx` | Top-level state, effects, search, selection, desktop/mobile layout. |
| `src/types.ts` | Shared domain types for coordinates, restaurants, and predictions. |
| `src/index.css` | Tailwind import, global layout reset, weather overlay animations. |
| `src/components/MapView.tsx` | MapLibre setup, TomTom style handling, 2D/3D mode, restaurant bars, selected focus state, route line, center circle. |
| `src/components/RestaurantSheet.tsx` | Restaurant list cards with cuisine color, photo, orders, wait, and rating. |
| `src/components/RestaurantDetailPanel.tsx` | Floating selected-restaurant detail panel with visual prediction, dishes, and route ETA. |
| `src/components/PredictionSummary.tsx` | Reusable prediction summary component. Currently not mounted by `App.tsx`. |
| `src/components/WeatherOverlay.tsx` | Visual weather effect overlay. |
| `src/services/restaurantService.ts` | Google Places restaurant search client with Foursquare and demo fallbacks. |
| `src/services/categoryImagePool.ts` | Category-based placeholder restaurant image URL selection with low-repeat hashing. |
| `src/services/locationSearchService.ts` | TomTom location autocomplete client and normalization. |
| `src/services/weatherService.ts` | Open-Meteo current weather client and weather-code mapping. |
| `src/services/trafficService.ts` | TomTom traffic flow client and status mapping. |
| `src/services/routingService.ts` | Google Routes traffic-aware route client with TomTom fallback. |
| `src/services/predictionService.ts` | Rule-based wait-time and queue prediction model. |
| `api/` | Vercel-compatible API handlers for external providers. |
| `server/apiProxy.js` | Shared helper functions for API handlers. |
| `vite.config.ts` | Vite plugins, Tailwind, React, local API handler middleware, dev port. |

## State Ownership

`App.tsx` owns:

- Map center.
- Raw restaurants.
- Current weather snapshot.
- Current traffic snapshot.
- Location search query.
- Selected restaurant.
- Mobile bottom-sheet position.

`MapView.tsx` owns map-specific imperative state with refs:

- MapLibre map instance.
- User location marker.
- Restaurant marker instances.
- 2D/3D UI mode.

## Provider Boundary

The frontend does not call Foursquare or TomTom Traffic directly. It calls local `/api/...` endpoints so credentials can be injected server-side. The TomTom map style URL is intentionally client-visible because MapLibre needs it to load style and tile resources.

Restaurant card images are intentionally placeholder data. The app does not request paid/real venue photos. `restaurantService.ts` assigns `imageUrl` from `categoryImagePool.ts`, which builds a category-keyword URL and a deterministic `lock` from restaurant id to reduce visible repetition.

## Error Handling Strategy

The MVP keeps the map usable when optional data fails:

- Restaurant fetch failures are logged and leave the current restaurant list unchanged.
- Weather fetch failures set weather to `null` and show `Weather unavailable`.
- Traffic fetch failures set traffic to `null` and use a moderate traffic fallback label.
- Missing map style URL shows an inline configuration message instead of mounting MapLibre.

## Current Limitations

- No central backend persistence layer.
- No automated test suite yet.
- No user-reported wait-time ingestion yet.
- Prediction factors are generated but not all are currently shown in the main UI.
- The restaurant distance formatter labels kilometers as `mi`; fix this before relying on distance copy in production.
