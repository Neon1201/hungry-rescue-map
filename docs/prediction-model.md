# Prediction Model

## Overview

The prediction model is deterministic and rule-based. It estimates restaurant demand, order queue height, wait time, and the visual bar height from date, meal period, weather, rating, simulated historical order volume, location, category, and selected-route traffic.

Implementation: `src/services/predictionService.ts`

Traffic is intentionally route-scoped. The app does not fetch or display traffic for every road by default; it only applies traffic pressure after the user chooses a delivery point and selects a restaurant.

## Inputs

`buildPrediction(restaurant, context)` accepts:

- `restaurant`: id, category, position, distance, rating, and display fields.
- `context.now`: optional `Date` override for deterministic tests or simulations.
- `context.weather`: optional current weather snapshot.
- `context.traffic`: optional selected-route traffic snapshot.

Live restaurant ratings come from the restaurant provider when available. If no provider rating is returned, the app uses a stable simulated rating so ranking and demand scoring still work in demo mode.

## Output

The model returns `WaitPrediction`:

```ts
export type WaitPrediction = {
  busynessLevel: "low" | "medium" | "high";
  demandScore: number;
  barHeightPercent: number;
  waitTimeRange: [number, number];
  ordersAheadRange: [number, number];
  recommendedOrderTime: string;
  factors: string[];
};
```

## Demand Score

The model starts with `BASE_DEMAND_SCORE = 35` and clamps the final result between `0` and `100`:

```text
demandScore = clamp(
  35
  + mealPeakScore
  + holidayScore
  + weatherScore
  + ratingScore
  + historicalOrderScore
  + locationDemandScore
  + categoryScore
  + stableNoise,
  0,
  100
)
```

Signal behavior:

| Signal | Source | Effect |
| --- | --- | --- |
| Meal peak | Local time | Breakfast, lunch, and dinner windows raise demand; off-peak lowers it. |
| Holiday/date | Local date | Major food-ordering dates and weekends add demand pressure. |
| Weather | Open-Meteo | Rain, snow, and severe storms raise pickup/delivery demand. |
| Rating | Provider or stable fallback | Higher-rated restaurants receive more demand pressure. |
| Historical orders | Simulated stable baseline | Represents prior order intensity per restaurant/category. |
| Location | Distance and stable block density | Nearby and denser simulated blocks rank slightly busier. |
| Category | Restaurant category | Fast high-volume categories differ from slower prep categories. |
| Stable noise | Restaurant id and 30-minute window | Keeps nearby restaurants from looking identical. |

## Queue And Wait

Orders ahead are estimated first:

```text
ordersMidpoint = clamp(
  categoryBaselineOrders
  + demandScore * 0.18
  + restaurantOrderNoise,
  1,
  30
)
```

The range uses uncertainty:

- `±3` orders when midpoint is at least `16`.
- `±2` orders when midpoint is at least `9`.
- `±1` order otherwise.

Wait time is then derived from kitchen throughput and selected-route traffic:

```text
waitLow = clamp(4 + lowOrders * minutesPerOrder + trafficMinutes, 5, 55)
waitHigh = clamp(6 + highOrders * minutesPerOrder + trafficMinutes, waitLow + 1, 55)
```

Traffic wait pressure:

| Selected-route status | Wait adjustment |
| --- | --- |
| Closed | `+10` minutes |
| Heavy | `+7` minutes |
| Moderate | `+3` minutes |
| Light | `0` minutes |
| Unavailable | `0` minutes |

## Visual Bar

The map bar uses `barHeightPercent`, derived from the high end of `ordersAheadRange`:

```text
barHeightPercent = clamp(highOrders / 32 * 100, 16, 100)
```

Each restaurant receives a stable color from its id and category. The color identifies the restaurant; the height communicates predicted queue size.

## Category Profiles

| Category Match | Demand Adjustment | Minutes Per Order | Baseline Orders |
| --- | --- | --- | --- |
| Burger, pizza, fried chicken | `+8` | `1.7` | `7` |
| Japanese, sushi, ramen | `+6` | `2.6` | `5` |
| Breakfast, cafe, coffee, bakery | `+4` | `1.9` | `6` |
| Healthy, salad | `-4` | `2.1` | `4` |
| Other | `0` | `2.2` | `5` |

## Recommendation Text

- `high` with very high demand: `Faster if you order in 25 minutes.`
- `high`: `Wait 20 minutes for a shorter line.`
- `medium`: `Ordering in 10-15 minutes may be faster.`
- `low`: `Good time to order now.`

## Known Limitations

- Historical order data is simulated until a real backend stores previous order counts.
- Holiday logic uses a small fixed US-oriented date list.
- The severe weather model uses Open-Meteo weather codes; typhoon-style demand is represented by severe storm conditions.
- Google Places ratings, rating counts, photos, and Google Maps links are used when `VITE_GOOGLE_MAPS_API_KEY` is valid. Foursquare and deterministic demo data remain fallbacks when provider requests fail.
- Auckland synthetic restaurant rows provide restaurant-level calibration fields when the selected location is in Auckland and Google is unavailable: cuisine, segment, subregion, monthly orders, platform order split, and delivery radius. These rows are labeled as synthetic in the UI and are not treated as live Google data.
- Google does not expose live restaurant order queues, so `ordersAheadRange`, `waitTimeRange`, and `demandScore` remain prediction-model outputs.
