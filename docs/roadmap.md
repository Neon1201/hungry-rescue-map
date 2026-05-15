# Roadmap

## Current MVP

The current project includes:

- Location-aware map center with fallback coordinates.
- Nearby restaurant search through Foursquare Places.
- Current weather through Open-Meteo.
- Traffic flow through TomTom Traffic.
- Rule-based wait-time and queue estimates.
- Desktop and mobile map-first UI.
- TomTom/MapLibre 2D and 3D map mode.

## Near-Term Improvements

### Product

- Add a selected restaurant detail panel with prediction factors.
- Add popular-hours visualization for the current day.
- Show predicted wait time for the next 1-2 hours.
- Add confidence labels for predictions.
- Make filters functional beyond the current UI placeholders.

### Data

- Add user-reported wait-time submission.
- Store observed wait times in a backend database.
- Track prediction error over time.
- Calibrate category, weather, and traffic weights using observed data.

### Engineering

- Add targeted tests for `predictionService.ts`.
- Add API handler tests with mocked upstream responses.
- Wire the installed Playwright dependency into a real browser smoke-test setup for the main map flow.
- Fix the restaurant distance formatter so units match the calculation.
- Decide whether `PredictionSummary` should be mounted or removed.

## Original Four-Week MVP Plan

### Week 1

- Define test city and launch scope.
- Integrate restaurant provider.
- Fetch nearby restaurants.
- Build basic map page.

### Week 2

- Integrate weather provider.
- Integrate traffic provider.
- Build initial rule-based model.

### Week 3

- Display wait-time predictions.
- Display estimated orders ahead.
- Add confidence scoring.
- Build restaurant detail view.

### Week 4

- Add user feedback system.
- Store actual wait times.
- Analyze prediction errors.
- Adjust the rule-based model.

## Deferred Ideas

- User accounts and saved favorites.
- Push notifications for better order windows.
- Multi-city launch configuration.
- Provider abstraction if switching restaurant, map, or traffic vendors becomes likely.
