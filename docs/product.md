# Product Guide

## Purpose

Hungry Rescue Map helps hungry users avoid unexpectedly long restaurant waits. The product answers three practical questions:

- Which nearby restaurants are open and relevant right now?
- How long would I likely wait if I ordered now?
- Would it be better to order later?

## Primary User Flow

1. The user opens the website.
2. The browser asks for location permission.
3. If permission succeeds, the map centers on the user's location.
4. If permission fails or is unavailable, the app falls back to San Francisco coordinates.
5. The app loads nearby open restaurants.
6. The app loads current weather and nearby traffic flow.
7. Each restaurant receives a wait prediction.
8. The user can type a location keyword, pick an autocomplete suggestion to recenter the map, select a restaurant, drag the location pin, and switch the map between 2D and 3D.

## Core Outputs

Each restaurant can display:

- Restaurant name.
- Restaurant category.
- Distance from the selected center.
- Current busyness level.
- Estimated wait-time range.
- Estimated number of orders ahead.
- Recommendation for whether to order now or later.
- Factors that influenced the prediction.

## Busyness Levels

- `low`: maximum wait is 15 minutes or less.
- `medium`: maximum wait is more than 15 minutes and up to 30 minutes.
- `high`: maximum wait is more than 30 minutes.

## Supported Signals

The current rule-based model uses:

- Current time.
- Day of week.
- Meal-time windows.
- Restaurant category.
- Current weather condition.
- Nearby traffic status.
- Stable per-restaurant noise to avoid identical predictions for similar venues.

## MVP Scope

The current app is a frontend MVP with live provider integrations and a deterministic prediction model. It does not yet include:

- User accounts.
- Saved favorite restaurants.
- Historical wait-time storage.
- User-reported wait-time submission.
- A backend database.
- Machine-learning model training.

## Product Principles

- Keep the main answer visible: wait time, queue size, and order timing.
- Prefer understandable estimates over false precision.
- Show signal context when practical so users can trust the recommendation.
- Keep the interface responsive on common desktop and mobile viewport sizes.
