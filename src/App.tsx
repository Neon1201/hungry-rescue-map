import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { RestaurantDetailPanel } from "./components/RestaurantDetailPanel";
import { RestaurantSheet } from "./components/RestaurantSheet";
import { WeatherOverlay } from "./components/WeatherOverlay";
import { buildPrediction } from "./services/predictionService";
import { cuisineGroup, displayCategory } from "./services/categoryDisplayService";
import { recommendedDishesForCategory } from "./services/recommendedDishService";
import { fetchNearbyRestaurants } from "./services/restaurantService";
import { fetchCurrentWeather, type WeatherCondition, type WeatherSnapshot } from "./services/weatherService";
import { fetchRouteSummary } from "./services/routingService";
import type {
  BusynessLevel,
  Coordinates,
  Daypart,
  Restaurant,
  RestaurantDataError,
  RestaurantDataProvider,
  RestaurantDataStatus,
  RestaurantWithPrediction,
  RouteSummary
} from "./types";

const MapView = lazy(() => import("./components/MapView").then((module) => ({ default: module.MapView })));

type ResultMode = "fastest" | "rated" | "cuisine" | "range";
type BusynessFilter = "all" | "low" | "medium" | "high";
type RangeFilter = "nearby" | "all";

const DEFAULT_MAP_CENTER: Coordinates = {
  lat: -36.8485,
  lng: 174.7633
};
const BRAND_RED = "#F54800";
const BUSYNESS_FILTER_OPTIONS = [
  { label: "All", shortLabel: "All", value: "all" as const, color: "#0F172A" },
  { label: "Low", shortLabel: "L", value: "low" as const, color: "#1F6EF2" },
  { label: "Medium", shortLabel: "M", value: "medium" as const, color: "#FFD436" },
  { label: "High", shortLabel: "H", value: "high" as const, color: "#F54800" }
];

function isSameCenter(current: Coordinates, next: Coordinates): boolean {
  return Math.abs(current.lat - next.lat) < 0.000001 && Math.abs(current.lng - next.lng) < 0.000001;
}

function averageRange(range: [number, number]): number {
  return (range[0] + range[1]) / 2;
}

function relativePressureScore(restaurant: RestaurantWithPrediction): number {
  return averageRange(restaurant.prediction.waitTimeRange) + averageRange(restaurant.prediction.ordersAheadRange) * 1.8;
}

function recommendedOrderTimeForLevel(level: BusynessLevel): string {
  if (level === "high") {
    return "Wait 20 minutes for a shorter line.";
  }
  if (level === "medium") {
    return "Ordering in 10-15 minutes may be faster.";
  }
  return "Good time to order now.";
}

function applyRelativeBusyness(restaurants: RestaurantWithPrediction[]): RestaurantWithPrediction[] {
  if (restaurants.length === 0) {
    return restaurants;
  }

  const ranked = [...restaurants].sort((a, b) => relativePressureScore(a) - relativePressureScore(b));
  const lowCount = Math.max(1, Math.ceil(ranked.length * 0.2));
  const highStart = Math.floor(ranked.length * 0.8);
  const levelById = new Map<string, BusynessLevel>();

  ranked.forEach((restaurant, index) => {
    const waitMax = restaurant.prediction.waitTimeRange[1];
    const ordersMidpoint = averageRange(restaurant.prediction.ordersAheadRange);
    const isRelativeLow = index < lowCount;
    const isRelativeHigh = index >= highStart && waitMax > 55 && ordersMidpoint > 20;

    if (isRelativeLow) {
      levelById.set(restaurant.id, "low");
      return;
    }
    if (isRelativeHigh) {
      levelById.set(restaurant.id, "high");
      return;
    }
    levelById.set(restaurant.id, "medium");
  });

  return restaurants.map((restaurant) => {
    const level = levelById.get(restaurant.id) ?? "medium";
    return {
      ...restaurant,
      prediction: {
        ...restaurant.prediction,
        busynessLevel: level,
        recommendedOrderTime: recommendedOrderTimeForLevel(level),
        factors: [
          `Relative queue rank: fastest 20% is Low; slowest 20% is High only above 55 min wait and 20 orders ahead.`,
          ...restaurant.prediction.factors
        ]
      }
    };
  });
}

function daypartFromDate(date: Date, weather?: WeatherSnapshot | null): Daypart {
  if (weather?.sunriseAt && weather.sunsetAt) {
    const time = date.getTime();
    const sunrise = new Date(weather.sunriseAt).getTime();
    const sunset = new Date(weather.sunsetAt).getTime();
    const eveningEnds = sunset + 2 * 60 * 60 * 1000;

    if (time >= sunrise && time < sunset) {
      return "day";
    }
    if (time >= sunset && time < eveningEnds) {
      return "evening";
    }
    return "night";
  }

  const hour = date.getHours();
  if (hour >= 6 && hour < 17) {
    return "day";
  }
  if (hour >= 17 && hour < 21) {
    return "evening";
  }
  return "night";
}

function formatClock(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit"
  }).format(date);
}

function devWeatherOverride(): WeatherCondition | null {
  if (!import.meta.env.DEV) {
    return null;
  }

  const value = new URLSearchParams(window.location.search).get("weather")?.toLowerCase();
  if (value === "clear" || value === "cloudy" || value === "drizzle" || value === "rain" || value === "thunderstorm") {
    return value;
  }

  return null;
}

function devDaypartOverride(): Daypart | null {
  if (!import.meta.env.DEV) {
    return null;
  }

  const value = new URLSearchParams(window.location.search).get("daypart")?.toLowerCase();
  if (value === "day" || value === "evening" || value === "night") {
    return value;
  }

  return null;
}

function normalizeRestaurantDataError(error: unknown): RestaurantDataError {
  if (typeof error === "object" && error !== null && "provider" in error) {
    const candidate = error as RestaurantDataError;
    return {
      provider: "google",
      code: candidate.code,
      message: candidate.message || "Google Places unavailable"
    };
  }
  if (error instanceof Error) {
    return {
      provider: "google",
      message: error.message
    };
  }
  return {
    provider: "google",
    message: "Google Places unavailable"
  };
}

function WeatherStatusIcon({ condition }: { condition: WeatherCondition }) {
  if (condition === "clear") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-amber-500" aria-hidden="true">
        <circle cx="12" cy="12" r="4" fill="currentColor" />
        <path
          d="M12 2.75v2.5M12 18.75v2.5M21.25 12h-2.5M5.25 12h-2.5M18.55 5.45l-1.75 1.75M7.2 16.8l-1.75 1.75M18.55 18.55l-1.75-1.75M7.2 7.2 5.45 5.45"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.8"
        />
      </svg>
    );
  }

  if (condition === "thunderstorm") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-violet-500" aria-hidden="true">
        <path
          d="M8 16.5h8.4a3.6 3.6 0 0 0 .4-7.18 5.2 5.2 0 0 0-9.88-1.3A4.35 4.35 0 0 0 8 16.5Z"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
        <path d="m12.8 12-2.1 4h2.4l-1.9 4.25 4-5.55h-2.5L14.2 12h-1.4Z" fill="currentColor" />
      </svg>
    );
  }

  if (condition === "rain" || condition === "drizzle") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-sky-500" aria-hidden="true">
        <path
          d="M7.8 15.5h8.6a3.5 3.5 0 0 0 .35-6.98 5.2 5.2 0 0 0-9.9-1.18A4.25 4.25 0 0 0 7.8 15.5Z"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
        <path d="M8.5 18.25v1.5M12 17.5v1.5M15.5 18.25v1.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-slate-500" aria-hidden="true">
      <path
        d="M7.8 16h8.8a3.6 3.6 0 0 0 .35-7.18 5.25 5.25 0 0 0-10-1.15A4.35 4.35 0 0 0 7.8 16Z"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 text-slate-500" aria-hidden="true">
      <circle cx="11" cy="11" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <path d="m15.4 15.4 4.2 4.2" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.9" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 text-slate-500" aria-hidden="true">
      <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.9" />
    </svg>
  );
}

function HungryHeader({
  weather,
  currentTime
}: {
  weather: WeatherSnapshot | null;
  daypart: Daypart;
  currentTime: Date;
}) {
  const weatherText = weather ? `${weather.temperatureC}°C` : "Weather unavailable";

  return (
    <div className="flex items-start justify-between gap-1 overflow-hidden">
      <div className="flex min-w-0 items-center gap-1.5">
        <img src="/logo.svg" alt="" className="h-10 w-14 shrink-0 object-contain" />
        <p className="min-w-0 text-[clamp(1.1rem,1.55vw,1.55rem)] font-black leading-none tracking-normal text-slate-950">
          Hungry Rescue
        </p>
      </div>
      <div className="ml-auto w-fit max-w-[82px] shrink-0 rounded-2xl border border-slate-200/80 bg-white/75 px-2 py-1.5 text-right">
        <div className="flex items-center justify-end gap-2 text-sm font-black text-slate-800">
          {weather ? <WeatherStatusIcon condition={weather.condition} /> : null}
          <span className="truncate">{weatherText}</span>
        </div>
        <p className="mt-0.5 whitespace-nowrap text-[11px] font-extrabold text-slate-500">{formatClock(currentTime)}</p>
      </div>
    </div>
  );
}

function DataStatusBanner({
  status,
  provider,
  error,
  updatedAt
}: {
  status: RestaurantDataStatus;
  provider: RestaurantDataProvider;
  error: RestaurantDataError | null;
  updatedAt: Date | null;
}) {
  if (status === "loading") {
    return <p className="rounded-2xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-800">Fetching Google restaurants...</p>;
  }
  if (status === "error") {
    return (
      <p className="rounded-2xl bg-[#F54800]/10 px-3 py-2 text-xs font-black text-[#F54800]">
        Google Places unavailable{error?.code ? ` · ${error.code}` : ""}
      </p>
    );
  }
  if (provider === "demo") {
    return <p className="rounded-2xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-800">Demo data · Google unavailable</p>;
  }
  if (provider === "auckland-synthetic") {
    return (
      <p className="rounded-2xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-800">
        Auckland synthetic dataset{updatedAt ? ` · Updated ${formatClock(updatedAt)}` : ""} · Google unavailable
      </p>
    );
  }
  if (provider === "google-cache") {
    return (
      <p className="rounded-2xl bg-slate-950 px-3 py-2 text-xs font-black text-white">
        Google cached local library{updatedAt ? ` · Loaded ${formatClock(updatedAt)}` : ""}
      </p>
    );
  }
  return (
    <p className="rounded-2xl bg-slate-950 px-3 py-2 text-xs font-black text-white">
      Google Places{updatedAt ? ` · Updated ${formatClock(updatedAt)}` : ""}
    </p>
  );
}

export default function App() {
  const [center, setCenter] = useState<Coordinates>(DEFAULT_MAP_CENTER);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantDataStatus, setRestaurantDataStatus] = useState<RestaurantDataStatus>("loading");
  const [restaurantDataError, setRestaurantDataError] = useState<RestaurantDataError | null>(null);
  const [restaurantDataProvider, setRestaurantDataProvider] = useState<RestaurantDataProvider>(null);
  const [lastRestaurantUpdatedAt, setLastRestaurantUpdatedAt] = useState<Date | null>(null);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeStatus, setRouteStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [routeRequestVersion, setRouteRequestVersion] = useState(0);
  const [restaurantQuery, setRestaurantQuery] = useState("");
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [sheetState, setSheetState] = useState<"peek" | "half" | "full">("peek");
  const [selectedCuisine, setSelectedCuisine] = useState("all");
  const [resultMode, setResultMode] = useState<ResultMode>("fastest");
  const [busynessFilter, setBusynessFilter] = useState<BusynessFilter>("all");
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>("nearby");
  const [selectedRestaurantSnapshot, setSelectedRestaurantSnapshot] = useState<RestaurantWithPrediction | null>(null);
  const [showMapLabels, setShowMapLabels] = useState(true);
  const [isRestaurantPanelCollapsed, setIsRestaurantPanelCollapsed] = useState(false);
  const [, setSelectedMarkerAnchor] = useState<{ x: number; y: number } | null>(null);
  const restaurantsWithPredictionRef = useRef<RestaurantWithPrediction[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const dragStartOffset = useRef(0);
  const [dragOffset, setDragOffset] = useState(0);
  const hasRestaurantQuery = restaurantQuery.trim().length > 0;
  const daypart = devDaypartOverride() ?? daypartFromDate(currentTime, weather);
  const weatherCondition = devWeatherOverride() ?? weather?.condition ?? "cloudy";

  const handleLocationChange = useCallback((nextCenter: Coordinates) => {
    setRouteSummary(null);
    setRouteStatus(selectedRestaurantId ? "loading" : "idle");
    setSelectedMarkerAnchor(null);
    setRouteRequestVersion((version) => version + 1);
    setCenter((currentCenter) => (isSameCenter(currentCenter, nextCenter) ? currentCenter : nextCenter));
  }, [selectedRestaurantId]);

  const handleRestaurantSelection = useCallback((restaurantId: string | null) => {
    setRouteSummary(null);
    setRouteStatus("idle");
    setSelectedMarkerAnchor(null);
    setRouteRequestVersion((version) => version + 1);
    setSelectedRestaurantId(restaurantId);
    setIsRestaurantPanelCollapsed(Boolean(restaurantId));
    setSelectedRestaurantSnapshot(
      restaurantId ? restaurantsWithPredictionRef.current.find((restaurant) => restaurant.id === restaurantId) ?? null : null
    );
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadRestaurants() {
      setRestaurantDataStatus("loading");
      setRestaurantDataError(null);
      try {
        const liveRestaurants = await fetchNearbyRestaurants(center, undefined, rangeFilter);
        if (!cancelled) {
          setRestaurants(liveRestaurants);
          setRestaurantDataStatus("ready");
          setRestaurantDataProvider(
            liveRestaurants[0]?.provider === "demo"
              ? "demo"
              : liveRestaurants[0]?.provider === "auckland-synthetic"
                ? "auckland-synthetic"
                : liveRestaurants[0]?.provider === "google-cache"
                  ? "google-cache"
                  : "google"
          );
          setLastRestaurantUpdatedAt(new Date());
        }
      } catch (error) {
        if (!cancelled) {
          setRestaurants([]);
          setRestaurantDataStatus("error");
          setRestaurantDataProvider(null);
          setRestaurantDataError(normalizeRestaurantDataError(error));
          setLastRestaurantUpdatedAt(null);
        }
      }
    }

    void loadRestaurants();
    const timer = window.setInterval(() => {
      void loadRestaurants();
    }, 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [center, rangeFilter]);

  useEffect(() => {
    let cancelled = false;

    async function loadWeather() {
      try {
        const currentWeather = await fetchCurrentWeather(center);
        if (!cancelled) {
          setWeather(currentWeather);
        }
      } catch {
        if (!cancelled) {
          setWeather(null);
        }
      }
    }

    void loadWeather();
    const timer = window.setInterval(() => {
      void loadWeather();
    }, 10 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [center]);

  const restaurantsWithPrediction = useMemo<RestaurantWithPrediction[]>(() => {
    const predictions = restaurants.map((restaurant) => ({
      ...restaurant,
      prediction: buildPrediction(restaurant, { weather })
    }));
    return applyRelativeBusyness(predictions);
  }, [restaurants, weather]);

  useEffect(() => {
    restaurantsWithPredictionRef.current = restaurantsWithPrediction;
    if (!selectedRestaurantId) {
      return;
    }
    const refreshedSelection = restaurantsWithPrediction.find((restaurant) => restaurant.id === selectedRestaurantId);
    if (refreshedSelection) {
      setSelectedRestaurantSnapshot(refreshedSelection);
    }
  }, [restaurantsWithPrediction, selectedRestaurantId]);

  const availableCuisines = useMemo<string[]>(() => {
    return Array.from(new Set(restaurantsWithPrediction.map((restaurant) => cuisineGroup(restaurant.category)))).sort((a, b) => a.localeCompare(b));
  }, [restaurantsWithPrediction]);

  const cuisineCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const restaurant of restaurantsWithPrediction) {
      const group = cuisineGroup(restaurant.category);
      counts.set(group, (counts.get(group) ?? 0) + 1);
    }
    return counts;
  }, [restaurantsWithPrediction]);

  const filteredRestaurantsWithPrediction = useMemo<RestaurantWithPrediction[]>(() => {
    let filtered = restaurantsWithPrediction;
    const query = restaurantQuery.trim().toLowerCase();
    const canFilterByBusyness = resultMode === "fastest" || resultMode === "range";

    if (resultMode === "cuisine" && selectedCuisine !== "all") {
      filtered = filtered.filter((restaurant) => cuisineGroup(restaurant.category) === selectedCuisine);
    }

    if (canFilterByBusyness && busynessFilter !== "all") {
      filtered = filtered.filter((restaurant) => restaurant.prediction.busynessLevel === busynessFilter);
    }

    if (query.length > 0) {
      filtered = filtered.filter((restaurant) => {
        const searchableText = [
          restaurant.name,
          restaurant.category,
          cuisineGroup(restaurant.category),
          restaurant.segment,
          restaurant.subregion,
          ...recommendedDishesForCategory(restaurant.category)
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return searchableText.includes(query);
      });
    }

    const sorted = [...filtered].sort((a, b) => {
      if (resultMode === "range") {
        return a.distanceMeters - b.distanceMeters;
      }
      if (resultMode === "rated") {
        return b.rating - a.rating || averageRange(a.prediction.waitTimeRange) - averageRange(b.prediction.waitTimeRange);
      }
      if (resultMode === "cuisine") {
        return b.rating - a.rating || averageRange(a.prediction.waitTimeRange) - averageRange(b.prediction.waitTimeRange);
      }
      return averageRange(a.prediction.waitTimeRange) - averageRange(b.prediction.waitTimeRange) || a.distanceMeters - b.distanceMeters;
    });

    return resultMode === "range" && rangeFilter === "all" ? sorted : sorted.slice(0, 10);
  }, [busynessFilter, rangeFilter, restaurantQuery, restaurantsWithPrediction, resultMode, selectedCuisine]);

  const selectedRestaurant = useMemo(
    () =>
      restaurantsWithPrediction.find((restaurant) => restaurant.id === selectedRestaurantId) ??
      (selectedRestaurantSnapshot?.id === selectedRestaurantId ? selectedRestaurantSnapshot : null),
    [restaurantsWithPrediction, selectedRestaurantId, selectedRestaurantSnapshot]
  );

  const mapRestaurantsWithPrediction = useMemo(() => {
    if (!selectedRestaurant || filteredRestaurantsWithPrediction.some((restaurant) => restaurant.id === selectedRestaurant.id)) {
      return filteredRestaurantsWithPrediction;
    }
    return [...filteredRestaurantsWithPrediction, selectedRestaurant];
  }, [filteredRestaurantsWithPrediction, selectedRestaurant]);

  useEffect(() => {
    if (filteredRestaurantsWithPrediction.length === 0) {
      return;
    }
  }, [filteredRestaurantsWithPrediction.length]);

  useEffect(() => {
    if (restaurantsWithPrediction.length === 0) {
      setSelectedCuisine("all");
    }
  }, [restaurantsWithPrediction.length]);

  useEffect(() => {
    if (!selectedRestaurant) {
      setRouteSummary(null);
      setRouteStatus("idle");
      setSelectedMarkerAnchor(null);
      return;
    }

    const destination = selectedRestaurant.position;
    let cancelled = false;
    const origin = center;

    async function loadRoute() {
      try {
        setRouteSummary(null);
        setRouteStatus("loading");
        const currentRoute = await fetchRouteSummary(origin, destination);
        if (!cancelled) {
          setRouteSummary(currentRoute);
          setRouteStatus("ready");
        }
      } catch {
        if (!cancelled) {
          setRouteSummary(null);
          setRouteStatus("error");
        }
      }
    }

    void loadRoute();
    return () => {
      cancelled = true;
    };
  }, [center, routeRequestVersion, selectedRestaurant]);

  const baseOffset = sheetState === "peek" ? 78 : sheetState === "half" ? 380 : 740;
  const mobileTranslateY = `translateY(calc(100% - ${baseOffset}px + ${dragOffset}px))`;

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    dragStartY.current = event.clientY;
    dragStartOffset.current = 0;
    setDragOffset(0);
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDragging || dragStartY.current === null) {
      return;
    }
    const delta = event.clientY - dragStartY.current;
    setDragOffset(delta);
    dragStartOffset.current = delta;
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) {
      return;
    }
    event.currentTarget.releasePointerCapture(event.pointerId);
    setIsDragging(false);
    const delta = dragStartOffset.current;
    setDragOffset(0);
    if (delta < -120) {
      setSheetState((prev) => (prev === "peek" ? "half" : "full"));
      return;
    }
    if (delta > 120) {
      setSheetState((prev) => (prev === "full" ? "half" : "peek"));
      return;
    }
  };

  const handleResultModeChange = (mode: ResultMode) => {
    setResultMode(mode);
    if (mode === "rated") {
      setRangeFilter("nearby");
    }
  };

  const handleCollapsedModeChange = (mode: ResultMode) => {
    handleResultModeChange(mode);
    setIsRestaurantPanelCollapsed(false);
  };

  const handleCollapsedBusynessChange = (level: BusynessFilter) => {
    setBusynessFilter(level);
    setIsRestaurantPanelCollapsed(false);
  };

  const modeControls = (
    <div className="space-y-3">
      <div className="grid grid-cols-4 rounded-full border border-slate-200 bg-white p-1">
        {[
          { label: "Top Rated", value: "rated" as const },
          { label: "Speed", value: "fastest" as const },
          { label: "Cuisine", value: "cuisine" as const },
          { label: "Range", value: "range" as const }
        ].map((mode) => (
          <button
            key={mode.value}
            type="button"
            onClick={() => handleResultModeChange(mode.value)}
            className={`rounded-full px-3 py-2 text-xs font-bold transition ${
              resultMode === mode.value ? "bg-[#F54800] text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {(resultMode === "fastest" || resultMode === "range") ? (
        <div className="flex flex-wrap gap-2">
          {BUSYNESS_FILTER_OPTIONS.map((level) => {
            const isActive = busynessFilter === level.value;
            return (
              <button
                key={level.value}
                type="button"
                onClick={() => setBusynessFilter(level.value)}
                className="rounded-full border px-3 py-1.5 text-xs font-black transition hover:shadow-sm"
                style={{
                  borderColor: level.color,
                  background: isActive ? level.color : "#FFFFFF",
                  color: isActive ? "#FFFFFF" : level.color
                }}
              >
                {level.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {resultMode === "cuisine" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
          <p className="px-2 pb-1.5 pt-1 text-[11px] font-black uppercase tracking-normal text-slate-500">
            {availableCuisines.length} cuisine types
          </p>
          <div className="max-h-40 overflow-y-auto">
            {[{ label: "All cuisines", value: "all", count: restaurantsWithPrediction.length }, ...availableCuisines.map((cuisine) => ({
              label: displayCategory(cuisine),
              value: cuisine,
              count: cuisineCounts.get(cuisine) ?? 0
            }))].map((cuisine) => {
              const accent = cuisine.value === "all" ? "#0F172A" : BRAND_RED;
              const isActive = selectedCuisine === cuisine.value;
              return (
                <button
                  key={cuisine.value}
                  type="button"
                  onClick={() => setSelectedCuisine(cuisine.value)}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                    isActive ? "bg-slate-950 text-white" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span className="h-3 w-3 shrink-0 rounded-full border border-white/70" style={{ background: accent }} />
                  <span className="min-w-0 flex-1 truncate">{cuisine.label}</span>
                  <span className={isActive ? "text-white/70" : "text-slate-400"}>{cuisine.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {resultMode === "range" ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
          {[
            { label: "Nearby", value: "nearby" as const },
            { label: "Full map", value: "all" as const }
          ].map((range) => {
            const isActive = rangeFilter === range.value;
            return (
              <button
                key={range.value}
                type="button"
                onClick={() => setRangeFilter(range.value)}
                className={`rounded-2xl border px-3 py-2 text-left transition ${
                  isActive ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="block text-xs font-black">{range.label}</span>
              </button>
            );
          })}
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setShowMapLabels((current) => !current)}
        className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-left text-xs font-black transition ${
          showMapLabels ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100" : "border-slate-950 bg-slate-950 text-white"
        }`}
      >
        <span>{showMapLabels ? "Hide map names and counts" : "Show map names and counts"}</span>
        <span className={`h-4 w-7 rounded-full p-0.5 transition ${showMapLabels ? "bg-slate-200" : "bg-white/30"}`}>
          <span className={`block h-3 w-3 rounded-full bg-current transition ${showMapLabels ? "translate-x-0" : "translate-x-3"}`} />
        </span>
      </button>
    </div>
  );

  const collapsedRailControls = (
    <div className="relative h-full w-full">
      <button
        type="button"
        aria-label="Show restaurant list"
        onClick={() => setIsRestaurantPanelCollapsed(false)}
        className="absolute left-[10px] top-5 flex h-16 w-16 items-center justify-center rounded-l-none rounded-r-2xl border-y border-r border-slate-200 bg-white/95 shadow-lg transition hover:bg-white"
      >
        <img src="/logo.svg" alt="" className="h-11 w-14 object-contain" />
      </button>
      <div className="absolute left-[10px] top-28 flex flex-col gap-2">
        {[
          { label: "Rated", value: "rated" as const },
          { label: "Speed", value: "fastest" as const },
          { label: "Cuisine", value: "cuisine" as const },
          { label: "Range", value: "range" as const }
        ].map((mode) => {
          const isActive = resultMode === mode.value;
          return (
            <button
              key={mode.value}
              type="button"
              onClick={() => handleCollapsedModeChange(mode.value)}
              className={`h-12 w-[132px] rounded-l-none rounded-r-[24px] border-y border-r px-5 text-left text-base font-black shadow-md transition ${
                isActive
                  ? "border-[#F54800] bg-[#F54800] text-white"
                  : "border-slate-200 bg-white/95 text-slate-700 hover:bg-white"
              }`}
            >
              {mode.label}
            </button>
          );
        })}
        {(resultMode === "fastest" || resultMode === "range") ? (
          <div className="flex w-[132px] flex-wrap gap-2 rounded-l-none rounded-r-[24px] border-y border-r border-slate-200 bg-white/95 p-3 shadow-md">
            {BUSYNESS_FILTER_OPTIONS.map((level) => {
              const isActive = busynessFilter === level.value;
              return (
                <button
                  key={level.value}
                  type="button"
                  onClick={() => handleCollapsedBusynessChange(level.value)}
                  className="h-9 min-w-9 rounded-full border px-2 text-sm font-black transition"
                  style={{
                    borderColor: level.color,
                    background: isActive ? level.color : "#FFFFFF",
                    color: isActive ? "#FFFFFF" : level.color
                  }}
                >
                  {level.shortLabel}
                </button>
              );
            })}
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => setShowMapLabels((current) => !current)}
          className={`h-12 w-[132px] rounded-l-none rounded-r-[24px] border-y border-r px-5 text-left text-base font-black shadow-md transition ${
            showMapLabels
              ? "border-slate-200 bg-white/95 text-slate-700 hover:bg-white"
              : "border-slate-950 bg-slate-950 text-white"
          }`}
        >
          Labels
        </button>
      </div>
    </div>
  );

  const renderLocationSearchControl = () => (
    <div className="relative w-full">
      <div className="flex items-center rounded-2xl border border-white/60 bg-white/90 p-1.5 shadow-lg backdrop-blur">
        <label className="relative w-full min-w-0">
          <span className="sr-only">Search restaurants</span>
          <button
            type="button"
            aria-label="Search restaurants"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => undefined}
            className={`absolute top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-700 transition-all duration-200 hover:bg-slate-100 ${
              hasRestaurantQuery ? "right-10" : "right-2"
            }`}
          >
            <SearchIcon />
          </button>
          <input
            value={restaurantQuery}
            onChange={(event) => {
              setRestaurantQuery(event.target.value);
            }}
            placeholder="Search restaurant, cuisine, dish"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-20 text-sm outline-none ring-sky-200 transition focus:border-sky-300 focus:ring-4"
          />
          <button
            type="button"
            aria-label="Clear restaurant search"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setRestaurantQuery("");
            }}
            className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-700 transition-all duration-200 hover:bg-slate-100 ${
              hasRestaurantQuery ? "scale-100 opacity-100" : "pointer-events-none scale-75 opacity-0"
            }`}
          >
            <CloseIcon />
          </button>
        </label>
      </div>
    </div>
  );

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-100 text-slate-900">
      <div className="absolute inset-0">
        <Suspense fallback={<div className="h-full w-full bg-slate-100" />}>
          <MapView
            center={center}
            restaurants={mapRestaurantsWithPrediction}
            selectedRestaurantId={selectedRestaurantId}
            routeSummary={routeSummary}
            daypart={daypart}
            showLabels={showMapLabels}
            onSelectRestaurant={handleRestaurantSelection}
            onLocationChange={handleLocationChange}
            onSelectedMarkerAnchorChange={setSelectedMarkerAnchor}
          />
        </Suspense>
        <WeatherOverlay condition={weatherCondition} daypart={daypart} />
      </div>

      {selectedRestaurant ? (
        <div
          id="restaurant-detail-panel"
          className="absolute right-3 top-3 bottom-3 z-[1002] hidden w-[380px] lg:block"
        >
          <RestaurantDetailPanel
            restaurant={selectedRestaurant}
            routeSummary={routeSummary}
            routeStatus={routeStatus}
            onClear={() => handleRestaurantSelection(null)}
          />
        </div>
      ) : null}

      <aside
        id="restaurant-panel"
        className={`absolute top-3 bottom-3 z-[1001] hidden border border-white/50 bg-white/88 shadow-2xl backdrop-blur transition-[transform,width] duration-300 ease-out lg:flex lg:flex-col ${
          selectedRestaurant && isRestaurantPanelCollapsed ? "left-0 items-center rounded-r-[32px] border-l-0 p-0" : "left-3 rounded-[28px] p-3"
        } ${selectedRestaurant && isRestaurantPanelCollapsed ? "overflow-visible" : "overflow-hidden"}`}
        style={{
          width: selectedRestaurant && isRestaurantPanelCollapsed ? 10 : "min(20vw, 360px)",
          transform: "translateX(0)"
        }}
      >
        {selectedRestaurant && isRestaurantPanelCollapsed ? (
          collapsedRailControls
        ) : (
          <>
            <div className="mb-3">
              <HungryHeader weather={weather} daypart={daypart} currentTime={currentTime} />
            </div>
            <div className="mb-3">{renderLocationSearchControl()}</div>
            <div className="mb-3">
              <DataStatusBanner
                status={restaurantDataStatus}
                provider={restaurantDataProvider}
                error={restaurantDataError}
                updatedAt={lastRestaurantUpdatedAt}
              />
            </div>
            <div className="mb-3">{modeControls}</div>
            <div className="min-h-0 flex-1">
              <RestaurantSheet
                restaurants={filteredRestaurantsWithPrediction}
                selectedRestaurantId={selectedRestaurantId}
                onSelectRestaurant={handleRestaurantSelection}
              />
            </div>
          </>
        )}
      </aside>

      <header id="location-search-overlay" className="absolute left-1/2 top-3 z-[1001] w-[min(560px,calc(100vw-1.5rem))] -translate-x-1/2 lg:hidden">
        {renderLocationSearchControl()}
      </header>

      <div id="mobile-sheet-panel" className="absolute inset-x-3 bottom-0 top-[76px] z-[1001] lg:hidden pointer-events-none">
        <div
          className="pointer-events-auto h-full touch-none"
          style={{ transform: mobileTranslateY, transition: isDragging ? "none" : "transform 220ms ease-out" }}
        >
          <div
            className="mx-auto mb-0.5 flex h-8 w-full max-w-[220px] items-center justify-center"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          >
            <div className="h-1.5 w-28 rounded-full bg-slate-400/80 shadow-[0_1px_1px_rgba(15,23,42,0.12)]" />
          </div>
          <div className="flex h-[calc(100%-10px)] flex-col rounded-t-3xl border border-white/70 bg-white/95 p-3 shadow-2xl backdrop-blur">
            <div className="mb-3">{modeControls}</div>
            <div className="mb-3">
              <RestaurantDetailPanel
                restaurant={selectedRestaurant}
                routeSummary={routeSummary}
                routeStatus={routeStatus}
                onClear={() => handleRestaurantSelection(null)}
              />
            </div>
            <RestaurantSheet
              restaurants={filteredRestaurantsWithPrediction}
              selectedRestaurantId={selectedRestaurantId}
              onSelectRestaurant={handleRestaurantSelection}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
