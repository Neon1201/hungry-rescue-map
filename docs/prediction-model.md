# Prediction Model

## Overview

The current prediction model is deterministic and rule-based. It estimates wait time and orders ahead from time, day, restaurant category, weather, traffic, and a small stable noise value.

Implementation: `src/services/predictionService.ts`

## Inputs

`buildPrediction(restaurant, context)` accepts:

- `restaurant`: restaurant id, category, position, and display fields.
- `context.now`: optional `Date` override for deterministic tests or simulations.
- `context.weather`: optional weather snapshot.
- `context.traffic`: optional traffic snapshot.

## Output

The model returns `WaitPrediction`:

```ts
export type WaitPrediction = {
  busynessLevel: "low" | "medium" | "high";
  waitTimeRange: [number, number];
  ordersAheadRange: [number, number];
  recommendedOrderTime: string;
  factors: string[];
};
```

## Demand Score

The model starts with `BASE_DEMAND_SCORE = 22` and adds signals:

- Meal-time demand from `scoreTimeDemand`.
- Restaurant category demand from `categoryProfile`.
- Weather demand from `scoreWeatherDemand`.
- Stable per-restaurant variation from `stableNoise`.

Traffic is applied later as wait pressure so it does not overstate kitchen queue size.

## Time Signals

The model recognizes these local time windows:

| Window | Time | Effect |
| --- | --- | --- |
| Breakfast shoulder | 7:30-8:00, 9:30-10:30 | Raises morning-focused venues, lowers regular restaurants. |
| Breakfast core | 8:00-9:30 | Strongly raises morning-focused venues, lowers regular restaurants. |
| Lunch shoulder | 11:00-11:30, 13:30-14:30 | Moderately raises demand. |
| Lunch core | 11:30-13:30 | Strongly raises demand. |
| Dinner shoulder | 17:00-18:00, 20:00-21:00 | Moderately raises demand. |
| Dinner core | 18:00-20:00 | Strongly raises regular restaurant demand. |
| Off peak | 21:00-7:00 | Lowers demand. |

Weekend demand is adjusted upward in several windows.

## Category Profiles

| Category Match | Demand Adjustment | Minutes Per Order | Notes |
| --- | --- | --- | --- |
| Burger or pizza | `+10` | `1.8` | Fast high-volume profile. |
| Japanese, sushi, or ramen | `+6` | `2.5` | Longer preparation profile. |
| Healthy or salad | `-4` | `2.1` | Steadier demand profile. |
| Other | `0` | `2.2` | Standard profile. |

Morning-focused categories include breakfast, cafe, coffee, and bakery.

## Weather Signals

| Condition | Demand Adjustment |
| --- | --- |
| Thunderstorm | `+10` |
| Rain | `+8` |
| Drizzle | `+5` |
| Cloudy | `+1` |
| Clear | `0` |
| Unavailable | `0` |

## Traffic Signals

Traffic affects wait range but not order-count demand:

| Status | Wait Adjustment |
| --- | --- |
| Closed | `+8` |
| Heavy | `+5` |
| Moderate | `+2` |
| Light | `0` |
| Unavailable | `0` |

## Wait-Time Calculation

The model calculates a midpoint:

```text
midpoint = clamp(8 + demandScore * 0.45 + trafficMinutes, 5, 40)
```

Spread is selected from the midpoint:

- `7` minutes if midpoint is at least `30`.
- `5` minutes if midpoint is at least `16`.
- `4` minutes otherwise.

The final range is clamped between `5` and `45` minutes.

## Orders-Ahead Calculation

Orders ahead are estimated from the midpoint of the wait range divided by category-specific `minutesPerOrder`. The range uses uncertainty of:

- `2` orders when midpoint orders are at least `10`.
- `1` order otherwise.

The final range is clamped between `1` and `25` orders.

## Recommendation Text

- `high`: `Wait 20-30 minutes for a shorter line.`
- `medium`: `Ordering in 10-15 minutes may be faster.`
- `low`: `Good time to order now.`

## Known Limitations

- Estimates are not calibrated against real wait-time observations yet.
- Restaurant staffing, kitchen capacity, online-order backlog, and delivery app demand are not modeled.
- Weather and traffic are city-level or nearby snapshots, not restaurant-specific demand proof.
- The model is deterministic by design and should be treated as guidance, not a guarantee.

## Future Improvements

- Add user-reported wait times.
- Store historical prediction and actual wait pairs.
- Calibrate category profiles with observed errors.
- Add confidence scoring.
- Expose factor explanations in the selected restaurant detail UI.
