export type BusynessLevel = "low" | "medium" | "high";

export type Coordinates = {
  lat: number;
  lng: number;
};

export type Restaurant = {
  id: string;
  provider?: "google" | "google-cache" | "foursquare" | "demo" | "auckland-synthetic";
  placeId?: string;
  name: string;
  category: string;
  segment?: string;
  subregion?: string;
  position: Coordinates;
  distanceMeters: number;
  rating: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  lastUpdatedAt: string;
  monthlyOrders?: number;
  platformOrders?: {
    uberEats?: number;
    doorDash?: number;
    selfDelivery?: number;
  };
  deliveryRadiusKm?: number;
};

export type RestaurantDataError = {
  provider: "google";
  code?: string;
  message: string;
};

export type RestaurantDataProvider = "google" | "google-cache" | "demo" | "auckland-synthetic" | null;

export type RestaurantDataStatus = "loading" | "ready" | "error";

export type Daypart = "day" | "evening" | "night";

export type RouteSummary = {
  coordinates: Coordinates[];
  distanceMeters: number;
  durationMinutes: number;
  trafficDelayMinutes: number;
  trafficStatus: "light" | "moderate" | "heavy" | "closed";
  provider: "google" | "tomtom";
};

export type WaitPrediction = {
  busynessLevel: BusynessLevel;
  demandScore: number;
  barHeightPercent: number;
  waitTimeRange: [number, number];
  ordersAheadRange: [number, number];
  recommendedOrderTime: string;
  factors: string[];
};

export type RestaurantWithPrediction = Restaurant & {
  prediction: WaitPrediction;
};
