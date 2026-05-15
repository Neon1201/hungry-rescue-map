# Deployment Guide

## Target Platform

The repository is structured to deploy cleanly on Vercel:

- Vite builds the static frontend.
- Files under `api/` act as serverless functions.
- Environment variables configure third-party providers.

## Build Command

```bash
npm run build
```

## Output Directory

```text
dist
```

## Required Environment Variables

Configure these in the deployment environment:

| Name | Required | Notes |
| --- | --- | --- |
| `VITE_FOURSQUARE_API_KEY` | Yes | Used by the Foursquare serverless handler. |
| `VITE_TOMTOM_API_KEY` | Yes | Used by the TomTom Traffic serverless handler. |
| `VITE_TOMTOM_STYLE_URL` | Yes | Used by the browser to load the map style. |

## Deployment Checklist

1. Run `npm install` if dependencies changed.
2. Run `npm run build` locally.
3. Confirm `.env.example` documents every required environment variable.
4. Configure production environment variables in Vercel.
5. Deploy.
6. Open the deployed URL and verify:
   - The map loads.
   - Browser geolocation fallback works when permission is denied.
   - Restaurant search results load.
   - Weather context loads.
   - Traffic context loads or gracefully falls back.

## Provider Notes

### Foursquare

Used for nearby restaurant search. The API key is passed as a bearer token by `api/foursquare/places/search.js`.

### Open-Meteo

Used for current weather. It does not require an API key in the current implementation.

### TomTom

Used for traffic flow and map style. Traffic uses a server-side key. The map style URL is consumed by MapLibre in the browser.

## Rollback

If a deployment breaks provider integration:

1. Check environment variables first.
2. Inspect serverless function logs for `/api/...` failures.
3. Roll back to the previous successful deployment if users are blocked.
4. Patch docs together with any provider, route, or env-var changes.
