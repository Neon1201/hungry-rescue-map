## Repository description

`hungry-rescue-map` is to develop a website that allows users to view how busy nearby restaurants are in real time, and predict:

- How long they would need to wait if they place an order now
- How many orders are currently ahead of them

### Core Outputs

- Nearby restaurant search
- Current busyness level: Low / Medium / High
- Estimated wait time: e.g., 15–25 minutes
- Estimated number of orders ahead: e.g., 4–8 orders
- Recommended ordering time: e.g., “Faster if you order in 20 minutes”

### The system can use the following signals:

- Current time
- Day of the week
- Whether it is peak meal time
- Weather conditions
- Traffic conditions
- Restaurant type
- Real user-reported wait times

--- 

## Local Startup

Use these commands when you need to start the app locally:

```bash
npm install
cp .env.example .env
npm run dev -- --host 0.0.0.0 --port 5173
```

Required local environment variables are documented in `docs/development.md`.

--- 

## Tech stack

Use these versions by default unless a task requires otherwise:

- Node.js 22 LTS
- Vite 8.0.10
- React 19.2.5
- React DOM 19.2.5
- TypeScript 5.9.3
- Tailwind CSS 4.2.4
- MapLibre GL 5.24.0
- Playwright 1.59.1 is installed, but no Playwright test suite is currently configured
- RESTful style APIs
- Api:
    - Map: MapLibre GL with TomTom Map Maker style URL
    - Restaurant: Foursquare Places API
    - Weather: Open-Meteo
    - Traffic: TomTom Traffic API
--- 

## Repository structure

- `src/`: React frontend source.
- `src/components/`: Map, restaurant sheet, prediction, and weather UI components.
- `src/services/`: Restaurant, weather, traffic, and prediction service modules.
- `api/`: Vercel-compatible API handlers for third-party provider proxying.
- `server/`: Shared server-side API proxy helpers.
- `docs/`: Project documentation for product, setup, architecture, APIs, prediction model, UI, deployment, and roadmap.
- `dist/`: Generated production build output. Do not edit by hand.
- `node_modules/`: Installed dependencies. Do not edit by hand.

## Project rules
- Bind the development server port to 5173
- Prefer simple, explicit, maintainable code over clever abstractions
- Current frontend UI work should use a light theme only
