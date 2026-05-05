import type { TrafficSnapshot } from "./trafficService";
import type { WeatherSnapshot } from "./weatherService";
import type { BusynessLevel, Restaurant, WaitPrediction } from "../types";

type PredictionContext = {
  now?: Date;
  weather?: WeatherSnapshot | null;
  traffic?: TrafficSnapshot | null;
};

type ScoreSignal = {
  score: number;
  factor: string;
};

type CategoryProfile = {
  demandScore: number;
  minutesPerOrder: number;
  factor: string;
};

const MIN_WAIT_MINUTES = 5;
const MAX_WAIT_MINUTES = 45;
const MAX_ORDERS_AHEAD = 25;
const BASE_DEMAND_SCORE = 22;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function categoryProfile(category: string): CategoryProfile {
  const normalized = category.toLowerCase();
  if (normalized.includes("burger") || normalized.includes("pizza")) {
    return {
      demandScore: 10,
      minutesPerOrder: 1.8,
      factor: `${category} tends to have quick high-volume orders.`
    };
  }
  if (normalized.includes("japanese") || normalized.includes("sushi") || normalized.includes("ramen")) {
    return {
      demandScore: 6,
      minutesPerOrder: 2.5,
      factor: `${category} orders often take longer to prepare.`
    };
  }
  if (normalized.includes("healthy") || normalized.includes("salad")) {
    return {
      demandScore: -4,
      minutesPerOrder: 2.1,
      factor: `${category} usually has steadier demand.`
    };
  }
  return {
    demandScore: 0,
    minutesPerOrder: 2.2,
    factor: `${category} uses the standard demand profile.`
  };
}

function isMorningFocusedCategory(category: string): boolean {
  const normalized = category.toLowerCase();
  return normalized.includes("breakfast") || normalized.includes("cafe") || normalized.includes("coffee") || normalized.includes("bakery");
}

function scoreTimeDemand(now: Date, category: string): ScoreSignal {
  const hour = now.getHours();
  const timeOfDay = hour + now.getMinutes() / 60;
  const day = now.getDay();
  const isWeekend = day === 0 || day === 6;
  const isBreakfastCore = timeOfDay >= 8 && timeOfDay < 9.5;
  const isBreakfastShoulder = (timeOfDay >= 7.5 && timeOfDay < 8) || (timeOfDay >= 9.5 && timeOfDay < 10.5);
  const isLunchCore = timeOfDay >= 11.5 && timeOfDay < 13.5;
  const isLunchShoulder = (timeOfDay >= 11 && timeOfDay < 11.5) || (timeOfDay >= 13.5 && timeOfDay < 14.5);
  const isDinnerCore = timeOfDay >= 18 && timeOfDay < 20;
  const isDinnerShoulder = (timeOfDay >= 17 && timeOfDay < 18) || (timeOfDay >= 20 && timeOfDay < 21);

  if (isBreakfastCore) {
    if (isMorningFocusedCategory(category)) {
      return {
        score: isWeekend ? 16 : 14,
        factor: "Breakfast peak is strongly increasing demand for morning-focused venues."
      };
    }
    return {
      score: -34,
      factor: "Breakfast hours are lowering regular restaurant demand."
    };
  }
  if (isBreakfastShoulder) {
    if (isMorningFocusedCategory(category)) {
      return {
        score: isWeekend ? 8 : 6,
        factor: "Breakfast shoulder hours are moderately increasing demand for morning-focused venues."
      };
    }
    return {
      score: -34,
      factor: "Morning off-peak hours are lowering regular restaurant demand."
    };
  }
  if (isLunchCore) {
    return {
      score: isWeekend ? 22 : 26,
      factor: "Lunch peak is strongly increasing order demand."
    };
  }
  if (isLunchShoulder) {
    return {
      score: isWeekend ? 8 : 8,
      factor: "Lunch shoulder hours are moderately increasing order demand."
    };
  }
  if (isDinnerCore) {
    if (isMorningFocusedCategory(category)) {
      return {
        score: 8,
        factor: "Dinner demand is limited for morning-focused venues."
      };
    }
    return {
      score: isWeekend ? 30 : 26,
      factor: "Dinner peak is strongly increasing order demand."
    };
  }
  if (isDinnerShoulder) {
    return {
      score: isWeekend ? 12 : 10,
      factor: "Dinner shoulder hours are moderately increasing order demand."
    };
  }
  if (hour >= 21 || hour <= 7) {
    return {
      score: -22,
      factor: "Off-peak hours are lowering order demand."
    };
  }
  return {
    score: isWeekend ? 8 : 4,
    factor: isWeekend ? "Weekend demand is slightly higher." : "Regular daytime demand."
  };
}

function scoreWeatherDemand(weather?: WeatherSnapshot | null): ScoreSignal {
  if (!weather) {
    return {
      score: 0,
      factor: "Weather unavailable."
    };
  }

  switch (weather.condition) {
    case "thunderstorm":
      return {
        score: 10,
        factor: "Thunderstorms are increasing pickup and delivery demand."
      };
    case "rain":
      return {
        score: 8,
        factor: "Rain is increasing pickup and delivery demand."
      };
    case "drizzle":
      return {
        score: 5,
        factor: "Drizzle is slightly increasing pickup demand."
      };
    case "clear":
      return {
        score: 0,
        factor: "Clear weather has no added demand pressure."
      };
    case "cloudy":
      return {
        score: 1,
        factor: "Cloudy weather has a small demand effect."
      };
    default:
      return {
        score: 0,
        factor: "Weather has no added demand pressure."
      };
  }
}

function stableNoise(id: string, now: Date): number {
  const windowSeed = now.getHours() * 2 + Math.floor(now.getMinutes() / 30);
  const textSeed = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return (textSeed * 17 + windowSeed * 31) % 7;
}

function trafficWaitAdjustment(traffic?: TrafficSnapshot | null): ScoreSignal {
  if (!traffic) {
    return {
      score: 0,
      factor: "Traffic unavailable."
    };
  }

  switch (traffic.status) {
    case "closed":
      return {
        score: 8,
        factor: "Nearby road closure is increasing total wait."
      };
    case "heavy":
      return {
        score: 5,
        factor: "Heavy traffic is increasing total wait."
      };
    case "moderate":
      return {
        score: 2,
        factor: "Moderate traffic is slightly increasing total wait."
      };
    case "light":
      return {
        score: 0,
        factor: "Light traffic has no added wait pressure."
      };
    default:
      return {
        score: 0,
        factor: "Traffic has no added wait pressure."
      };
  }
}

function waitLevel(waitMax: number): BusynessLevel {
  if (waitMax > 30) {
    return "high";
  }
  if (waitMax > 15) {
    return "medium";
  }
  return "low";
}

function estimateWaitRange(demandScore: number, trafficMinutes: number): [number, number] {
  const midpoint = clamp(8 + demandScore * 0.45 + trafficMinutes, MIN_WAIT_MINUTES, MAX_WAIT_MINUTES - 5);
  const spread = midpoint >= 30 ? 7 : midpoint >= 16 ? 5 : 4;
  const low = Math.round(clamp(midpoint - spread, MIN_WAIT_MINUTES, MAX_WAIT_MINUTES));
  const high = Math.round(clamp(midpoint + spread, low + 1, MAX_WAIT_MINUTES));

  return [low, high];
}

function estimateOrdersAhead(waitRange: [number, number], minutesPerOrder: number): [number, number] {
  // Queue estimates should be tighter than wait estimates because kitchen time varies per order.
  const midpointOrders = Math.round(((waitRange[0] + waitRange[1]) / 2) / minutesPerOrder);
  const uncertainty = midpointOrders >= 10 ? 2 : 1;
  const low = clamp(midpointOrders - uncertainty, 1, MAX_ORDERS_AHEAD);
  const high = clamp(midpointOrders + uncertainty, low + 1, MAX_ORDERS_AHEAD);

  return [low, high];
}

function recommendationFor(level: BusynessLevel): string {
  if (level === "high") {
    return "Wait 20-30 minutes for a shorter line.";
  }
  if (level === "medium") {
    return "Ordering in 10-15 minutes may be faster.";
  }
  return "Good time to order now.";
}

export function buildPrediction(restaurant: Restaurant, context: PredictionContext = {}): WaitPrediction {
  const now = context.now ?? new Date();
  const category = categoryProfile(restaurant.category);

  // Demand and wait are separated so traffic affects total wait without overstating kitchen queue size.
  const timeSignal = scoreTimeDemand(now, restaurant.category);
  const weatherSignal = scoreWeatherDemand(context.weather);
  const trafficSignal = trafficWaitAdjustment(context.traffic);
  const demandScore = BASE_DEMAND_SCORE + timeSignal.score + category.demandScore + weatherSignal.score + stableNoise(restaurant.id, now);
  const waitRange = estimateWaitRange(demandScore, trafficSignal.score);
  const ordersAheadRange = estimateOrdersAhead(waitRange, category.minutesPerOrder);
  const busynessLevel = waitLevel(waitRange[1]);

  return {
    busynessLevel,
    waitTimeRange: waitRange,
    ordersAheadRange,
    recommendedOrderTime: recommendationFor(busynessLevel),
    factors: [timeSignal.factor, category.factor, weatherSignal.factor, trafficSignal.factor]
  };
}
