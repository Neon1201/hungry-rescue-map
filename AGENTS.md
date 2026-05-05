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

--- 

## Tech stack

Use these versions by default unless a task requires otherwise:

- Node.js 22 LTS
- Vite 8
- React 19.2
- TypeScript 5.9
- Tailwind CSS 4.2
- Playwright 1.59.1
- RESTful style APIs
- Api:
    - Map: OpenStreetMap tiles
    - Restaurant: Overpass API
    - Weather: Open-Meteo
    - Traffic: TomTom Traffic API
--- 

## Repository structure

## Project rules
- Bind the development server port to 5173
- Prefer simple, explicit, maintainable code over clever abstractions
- Current frontend UI work should use a light theme only
