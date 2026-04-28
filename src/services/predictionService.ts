import type { BusynessLevel, Restaurant, WaitPrediction } from "../types";

type LevelProfile = {
  wait: [number, number];
  orders: [number, number];
  recommendation: string;
};

const LEVELS: Record<BusynessLevel, LevelProfile> = {
  low: {
    wait: [5, 12],
    orders: [1, 4],
    recommendation: "Good time to order now."
  },
  medium: {
    wait: [12, 24],
    orders: [5, 11],
    recommendation: "Ordering in 10-15 minutes may be faster."
  },
  high: {
    wait: [24, 42],
    orders: [12, 22],
    recommendation: "Wait 20-30 minutes for a shorter line."
  }
};

function categoryPressure(category: string): number {
  switch (category.toLowerCase()) {
    case "burgers":
    case "pizza":
      return 8;
    case "japanese":
      return 5;
    case "healthy":
      return -3;
    default:
      return 0;
  }
}

function timePressure(now: Date): number {
  const hour = now.getHours();
  const isLunch = hour >= 11 && hour <= 13;
  const isDinner = hour >= 18 && hour <= 20;
  if (isLunch || isDinner) {
    return 18;
  }
  if (hour >= 21 || hour <= 7) {
    return -8;
  }
  return 2;
}

function stableNoise(id: string, now: Date): number {
  const windowSeed = now.getHours() * 2 + Math.floor(now.getMinutes() / 30);
  const textSeed = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return (textSeed * 17 + windowSeed * 31) % 11;
}

function toLevel(score: number): BusynessLevel {
  if (score >= 55) {
    return "high";
  }
  if (score >= 33) {
    return "medium";
  }
  return "low";
}

export function buildPrediction(restaurant: Restaurant, now = new Date()): WaitPrediction {
  // Rule-based scoring keeps the MVP deterministic while still looking dynamic by time and category.
  const scoreBase = 30 + timePressure(now) + categoryPressure(restaurant.category) + stableNoise(restaurant.id, now);
  const finalScore = restaurant.isOpen ? scoreBase : 12;
  const level = restaurant.isOpen ? toLevel(finalScore) : "low";
  const profile = LEVELS[level];

  return {
    busynessLevel: level,
    waitTimeRange: profile.wait,
    ordersAheadRange: profile.orders,
    recommendedOrderTime: restaurant.isOpen ? profile.recommendation : "Restaurant closed. Check nearby open options.",
    confidence: restaurant.isOpen ? 0.72 : 0.92,
    factors: [
      `Time signal: ${now.getHours()}:00`,
      `Category pressure: ${restaurant.category}`,
      `Open status: ${restaurant.isOpen ? "Open" : "Closed"}`
    ]
  };
}
