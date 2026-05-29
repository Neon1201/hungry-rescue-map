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
  baselineOrders: number;
  factor: string;
};

const MIN_WAIT_MINUTES = 5;
const MAX_WAIT_MINUTES = 80;
const MAX_ORDERS_AHEAD = 32;
const BASE_DEMAND_SCORE = 35;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function hashText(value: string): number {
  return [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function categoryProfile(category: string): CategoryProfile {
  const normalized = category.toLowerCase();
  if (normalized.includes("burger") || normalized.includes("pizza") || normalized.includes("fried chicken")) {
    return {
      demandScore: 8,
      minutesPerOrder: 1.7,
      baselineOrders: 7,
      factor: `${category} gets a high-volume quick-service baseline.`
    };
  }
  if (normalized.includes("japanese") || normalized.includes("sushi") || normalized.includes("ramen")) {
    return {
      demandScore: 6,
      minutesPerOrder: 2.6,
      baselineOrders: 5,
      factor: `${category} gets longer preparation time per order.`
    };
  }
  if (normalized.includes("breakfast") || normalized.includes("cafe") || normalized.includes("coffee") || normalized.includes("bakery")) {
    return {
      demandScore: 4,
      minutesPerOrder: 1.9,
      baselineOrders: 6,
      factor: `${category} has a morning-focused demand profile.`
    };
  }
  if (normalized.includes("healthy") || normalized.includes("salad")) {
    return {
      demandScore: -4,
      minutesPerOrder: 2.1,
      baselineOrders: 4,
      factor: `${category} uses a steadier lower-spike profile.`
    };
  }
  return {
    demandScore: 0,
    minutesPerOrder: 2.2,
    baselineOrders: 5,
    factor: `${category} uses the standard demand profile.`
  };
}

function isMorningFocusedCategory(category: string): boolean {
  const normalized = category.toLowerCase();
  return normalized.includes("breakfast") || normalized.includes("cafe") || normalized.includes("coffee") || normalized.includes("bakery");
}

function scoreMealPeak(now: Date, category: string): ScoreSignal {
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
    return isMorningFocusedCategory(category)
      ? { score: isWeekend ? 18 : 15, factor: "Breakfast peak is raising demand for morning-focused venues." }
      : { score: -18, factor: "Breakfast hours reduce demand for regular restaurants." };
  }
  if (isBreakfastShoulder) {
    return isMorningFocusedCategory(category)
      ? { score: isWeekend ? 10 : 8, factor: "Breakfast shoulder is lifting morning-focused venues." }
      : { score: -14, factor: "Morning shoulder reduces regular restaurant demand." };
  }
  if (isLunchCore) {
    return { score: isWeekend ? 20 : 24, factor: "Lunch peak is strongly increasing order demand." };
  }
  if (isLunchShoulder) {
    return { score: 9, factor: "Lunch shoulder is moderately increasing order demand." };
  }
  if (isDinnerCore) {
    return isMorningFocusedCategory(category)
      ? { score: 6, factor: "Dinner creates limited demand for morning-focused venues." }
      : { score: isWeekend ? 28 : 24, factor: "Dinner peak is strongly increasing order demand." };
  }
  if (isDinnerShoulder) {
    return { score: isWeekend ? 13 : 10, factor: "Dinner shoulder is moderately increasing order demand." };
  }
  if (hour >= 21 || hour <= 7) {
    return { score: -16, factor: "Off-peak hours are lowering order demand." };
  }
  return { score: isWeekend ? 7 : 3, factor: isWeekend ? "Weekend daytime demand is slightly higher." : "Regular daytime demand." };
}

function scoreHolidayDemand(now: Date): ScoreSignal {
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const holidayDates = new Set(["1-1", "2-14", "7-4", "10-31", "11-11", "12-24", "12-25", "12-31"]);
  const key = `${month}-${day}`;
  const dayOfWeek = now.getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  if (holidayDates.has(key)) {
    return { score: 10, factor: "Holiday/date demand is increasing expected orders." };
  }
  if (isWeekend) {
    return { score: 4, factor: "Weekend date pattern adds light demand pressure." };
  }
  return { score: 0, factor: "No holiday demand adjustment." };
}

function scoreWeatherDemand(weather?: WeatherSnapshot | null): ScoreSignal {
  if (!weather) {
    return { score: 0, factor: "Weather unavailable." };
  }

  const isSnow = [71, 73, 75, 77, 85, 86].includes(weather.weatherCode);
  if (isSnow) {
    return { score: 12, factor: "Snow is increasing pickup and delivery demand." };
  }

  switch (weather.condition) {
    case "thunderstorm":
      return { score: 14, factor: "Severe storm weather is increasing delivery demand." };
    case "rain":
      return { score: 10, factor: "Rain is increasing pickup and delivery demand." };
    case "drizzle":
      return { score: 5, factor: "Drizzle is slightly increasing pickup demand." };
    case "cloudy":
      return { score: 1, factor: "Cloudy weather has a small demand effect." };
    case "clear":
    default:
      return { score: 0, factor: "Clear weather has no added demand pressure." };
  }
}

function scoreRatingDemand(rating: number): ScoreSignal {
  const normalizedRating = clamp(rating, 1, 5);
  const score = Math.round((normalizedRating - 3.5) * 8);
  return {
    score,
    factor: `${normalizedRating.toFixed(1)} rating adjusts demand by ${score >= 0 ? "+" : ""}${score}.`
  };
}

function scoreHistoricalOrders(restaurant: Restaurant, profile: CategoryProfile): ScoreSignal {
  if (typeof restaurant.monthlyOrders === "number") {
    const demandWindowOrders = restaurant.monthlyOrders / 180;
    const platformOrders =
      (restaurant.platformOrders?.uberEats ?? 0) +
      (restaurant.platformOrders?.doorDash ?? 0) +
      (restaurant.platformOrders?.selfDelivery ?? 0);
    const deliveryShare = restaurant.monthlyOrders > 0 ? platformOrders / restaurant.monthlyOrders : 0;
    const score = Math.round(clamp((demandWindowOrders - 6.5) * 2.4 + (deliveryShare - 0.65) * 8, -10, 18));
    return {
      score,
      factor: `${restaurant.subregion ?? "Auckland"} history: ${restaurant.monthlyOrders.toLocaleString()} monthly orders adjusts predicted demand by ${score >= 0 ? "+" : ""}${score}.`
    };
  }

  const simulatedHistory = profile.baselineOrders + (hashText(restaurant.id) % 7);
  const score = Math.round((simulatedHistory - 7) * 1.8);
  return {
    score,
    factor: `Simulated historical order baseline is ${simulatedHistory} orders per demand window.`
  };
}

function historicalBaselineOrders(restaurant: Restaurant, profile: CategoryProfile): number {
  if (typeof restaurant.monthlyOrders === "number") {
    return clamp(restaurant.monthlyOrders / 180, 3, 16);
  }

  return profile.baselineOrders;
}

function adjustedMinutesPerOrder(restaurant: Restaurant, profile: CategoryProfile): { value: number; factor: string } {
  let multiplier = 1;
  const notes: string[] = [];

  if (restaurant.segment === "QSR") {
    multiplier -= 0.12;
    notes.push("QSR segment speeds prep.");
  } else if (restaurant.segment === "Full-service") {
    multiplier += 0.15;
    notes.push("Full-service segment adds prep time.");
  } else if (restaurant.segment === "Ghost Kitchen") {
    multiplier -= 0.08;
    notes.push("Ghost kitchen setup speeds delivery flow.");
  }

  if (typeof restaurant.deliveryRadiusKm === "number" && restaurant.deliveryRadiusKm > 13) {
    multiplier += 0.08;
    notes.push("Wide delivery radius adds queue uncertainty.");
  }

  return {
    value: clamp(profile.minutesPerOrder * multiplier, 1.3, 3.2),
    factor: notes.length > 0 ? notes.join(" ") : profile.factor
  };
}

function scoreLocationDemand(restaurant: Restaurant): ScoreSignal {
  const distanceScore = restaurant.distanceMeters < 500 ? 5 : restaurant.distanceMeters < 1_200 ? 3 : restaurant.distanceMeters < 2_000 ? 1 : -2;
  const blockScore = Math.round(((Math.abs(restaurant.position.lat * 100) + Math.abs(restaurant.position.lng * 100)) % 5) - 2);
  const score = distanceScore + blockScore;
  return {
    score,
    factor: `Location demand adjusts by ${score >= 0 ? "+" : ""}${score} from proximity and simulated block density.`
  };
}

function stableNoise(id: string, now: Date): number {
  const windowSeed = now.getHours() * 2 + Math.floor(now.getMinutes() / 30);
  return ((hashText(id) * 17 + windowSeed * 31) % 7) - 3;
}

function trafficWaitAdjustment(traffic?: TrafficSnapshot | null): ScoreSignal {
  if (!traffic) {
    return { score: 0, factor: "Route traffic unavailable until a restaurant is selected." };
  }

  switch (traffic.status) {
    case "closed":
      return { score: 10, factor: "Road closure is increasing total wait." };
    case "heavy":
      return { score: 7, factor: "Heavy route traffic is increasing total wait." };
    case "moderate":
      return { score: 3, factor: "Moderate route traffic is slightly increasing total wait." };
    case "light":
    default:
      return { score: 0, factor: "Light route traffic has no added wait pressure." };
  }
}

function waitLevel(waitMax: number, ordersAheadRange: [number, number]): BusynessLevel {
  const ordersMidpoint = (ordersAheadRange[0] + ordersAheadRange[1]) / 2;
  if (waitMax > 55 && ordersMidpoint > 20) {
    return "high";
  }
  if (waitMax > 24 || ordersMidpoint > 10) {
    return "medium";
  }
  return "low";
}

function estimateOrdersAhead(demandScore: number, profile: CategoryProfile, restaurant: Restaurant): [number, number] {
  const baselineOrders = historicalBaselineOrders(restaurant, profile);
  const midpoint = clamp(
    baselineOrders + demandScore * 0.18 + (hashText(`${restaurant.id}-orders`) % 5) - 2,
    1,
    MAX_ORDERS_AHEAD - 2
  );
  const uncertainty = midpoint >= 16 ? 3 : midpoint >= 9 ? 2 : 1;
  const low = Math.round(clamp(midpoint - uncertainty, 1, MAX_ORDERS_AHEAD));
  const high = Math.round(clamp(midpoint + uncertainty, low + 1, MAX_ORDERS_AHEAD));
  return [low, high];
}

function estimateWaitRange(ordersAheadRange: [number, number], minutesPerOrder: number, trafficMinutes: number): [number, number] {
  const low = Math.round(clamp(4 + ordersAheadRange[0] * minutesPerOrder + trafficMinutes, MIN_WAIT_MINUTES, MAX_WAIT_MINUTES));
  const high = Math.round(clamp(6 + ordersAheadRange[1] * minutesPerOrder + trafficMinutes, low + 1, MAX_WAIT_MINUTES));
  return [low, high];
}

function recommendationFor(level: BusynessLevel, demandScore: number): string {
  if (level === "high") {
    return demandScore > 75 ? "Faster if you order in 25 minutes." : "Wait 20 minutes for a shorter line.";
  }
  if (level === "medium") {
    return "Ordering in 10-15 minutes may be faster.";
  }
  return "Good time to order now.";
}

export function buildPrediction(restaurant: Restaurant, context: PredictionContext = {}): WaitPrediction {
  const now = context.now ?? new Date();
  const profile = categoryProfile(restaurant.category);
  const operationProfile = adjustedMinutesPerOrder(restaurant, profile);
  const mealSignal = scoreMealPeak(now, restaurant.category);
  const holidaySignal = scoreHolidayDemand(now);
  const weatherSignal = scoreWeatherDemand(context.weather);
  const ratingSignal = scoreRatingDemand(restaurant.rating);
  const historySignal = scoreHistoricalOrders(restaurant, profile);
  const locationSignal = scoreLocationDemand(restaurant);
  const trafficSignal = trafficWaitAdjustment(context.traffic);
  const noise = stableNoise(restaurant.id, now);
  const demandScore = Math.round(
    clamp(
      BASE_DEMAND_SCORE +
        mealSignal.score +
        holidaySignal.score +
        weatherSignal.score +
        ratingSignal.score +
        historySignal.score +
        locationSignal.score +
        profile.demandScore +
        noise,
      0,
      100
    )
  );
  const ordersAheadRange = estimateOrdersAhead(demandScore, profile, restaurant);
  const waitRange = estimateWaitRange(ordersAheadRange, operationProfile.value, trafficSignal.score);
  const busynessLevel = waitLevel(waitRange[1], ordersAheadRange);

  return {
    busynessLevel,
    demandScore,
    barHeightPercent: Math.round(clamp((ordersAheadRange[1] / MAX_ORDERS_AHEAD) * 100, 16, 100)),
    waitTimeRange: waitRange,
    ordersAheadRange,
    recommendedOrderTime: recommendationFor(busynessLevel, demandScore),
    factors: [
      mealSignal.factor,
      holidaySignal.factor,
      weatherSignal.factor,
      ratingSignal.factor,
      historySignal.factor,
      locationSignal.factor,
      operationProfile.factor,
      trafficSignal.factor
    ]
  };
}
