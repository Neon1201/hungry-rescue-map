export type BusynessLevel = "low" | "medium" | "high";

export type Coordinates = {
  lat: number;
  lng: number;
};

export type Restaurant = {
  id: string;
  name: string;
  category: string;
  position: Coordinates;
  distanceMeters: number;
  imageUrl?: string;
  lastUpdatedAt: string;
};

export type WaitPrediction = {
  busynessLevel: BusynessLevel;
  waitTimeRange: [number, number];
  ordersAheadRange: [number, number];
  recommendedOrderTime: string;
  factors: string[];
};

export type RestaurantWithPrediction = Restaurant & {
  prediction: WaitPrediction;
};
