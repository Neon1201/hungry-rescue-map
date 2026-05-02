import { Suspense, lazy, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { RestaurantSheet } from "./components/RestaurantSheet";
import { WeatherOverlay } from "./components/WeatherOverlay";
import { buildPrediction } from "./services/predictionService";
import { fetchNearbyRestaurants } from "./services/restaurantService";
import { fetchTrafficSnapshot } from "./services/trafficService";
import { fetchCurrentWeather, type WeatherCondition, type WeatherSnapshot } from "./services/weatherService";
import type { Coordinates, Restaurant, RestaurantWithPrediction } from "./types";

const MapView = lazy(() => import("./components/MapView").then((module) => ({ default: module.MapView })));

const DEFAULT_MAP_CENTER: Coordinates = {
  lat: 37.7749,
  lng: -122.4194
};

const WEATHER_PREVIEW_SNAPSHOTS: WeatherSnapshot[] = [
  { temperatureC: 18, summary: "Clear sky", weatherCode: 0, condition: "clear" },
  { temperatureC: 12, summary: "Partly cloudy", weatherCode: 2, condition: "cloudy" },
  { temperatureC: 15, summary: "Drizzle", weatherCode: 51, condition: "drizzle" },
  { temperatureC: 11, summary: "Rain", weatherCode: 61, condition: "rain" },
  { temperatureC: 20, summary: "Thunderstorm", weatherCode: 95, condition: "thunderstorm" }
];
const WEATHER_PREVIEW_INTERVAL_MS = 2500;

function withinSearch(restaurant: RestaurantWithPrediction, keyword: string): boolean {
  if (!keyword) {
    return true;
  }

  const normalizedKeyword = keyword.toLowerCase();
  return (
    restaurant.name.toLowerCase().includes(normalizedKeyword) ||
    restaurant.category.toLowerCase().includes(normalizedKeyword)
  );
}

function waitLabel(waitTimeMin: number): string {
  if (waitTimeMin <= 15) {
    return "Low";
  }
  if (waitTimeMin <= 30) {
    return "Medium";
  }
  return "High";
}

function trafficLabel(status: "light" | "moderate" | "heavy" | "closed"): string {
  switch (status) {
    case "light":
      return "Light traffic";
    case "moderate":
      return "Moderate traffic";
    case "heavy":
      return "Heavy traffic";
    case "closed":
      return "Road closed nearby";
    default:
      return "Moderate traffic";
  }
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

export default function App() {
  const [center, setCenter] = useState<Coordinates>(DEFAULT_MAP_CENTER);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [weather, setWeather] = useState<WeatherSnapshot | null>({
    temperatureC: 18,
    summary: "Light rain",
    weatherCode: 61,
    condition: "rain"
  });
  const [trafficSummary, setTrafficSummary] = useState("Moderate traffic");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [sheetState, setSheetState] = useState<"peek" | "half" | "full">("peek");
  const [isDragging, setIsDragging] = useState(false);
  const [weatherPreviewIndex, setWeatherPreviewIndex] = useState(0);
  const dragStartY = useRef<number | null>(null);
  const dragStartOffset = useRef(0);
  const [dragOffset, setDragOffset] = useState(0);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCenter({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
      },
      () => {
        setCenter(DEFAULT_MAP_CENTER);
      },
      {
        enableHighAccuracy: false,
        timeout: 4000
      }
    );
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setWeatherPreviewIndex((currentIndex) => (currentIndex + 1) % WEATHER_PREVIEW_SNAPSHOTS.length);
    }, WEATHER_PREVIEW_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadRestaurants() {
      try {
        const liveRestaurants = await fetchNearbyRestaurants(center);
        if (!cancelled) {
          setRestaurants(liveRestaurants);
        }
      } catch (error) {
        console.error("Failed to load Foursquare restaurants:", error);
      }
    }

    void loadRestaurants();
    return () => {
      cancelled = true;
    };
  }, [center]);

  useEffect(() => {
    let cancelled = false;

    async function loadTraffic() {
      try {
        const currentTraffic = await fetchTrafficSnapshot(center);
        if (!cancelled) {
          setTrafficSummary(
            `${trafficLabel(currentTraffic.status)} · ${currentTraffic.currentSpeedKph}/${currentTraffic.freeFlowSpeedKph} km/h`
          );
        }
      } catch {
        if (!cancelled) {
          setTrafficSummary("Moderate traffic");
        }
      }
    }

    void loadTraffic();
    return () => {
      cancelled = true;
    };
  }, [center]);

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
    return () => {
      cancelled = true;
    };
  }, [center]);

  const restaurantsWithPrediction = useMemo<RestaurantWithPrediction[]>(() => {
    return restaurants.map((restaurant) => ({
      ...restaurant,
      prediction: buildPrediction(restaurant)
    }));
  }, [restaurants]);

  const filteredRestaurants = useMemo(() => {
    return restaurantsWithPrediction.filter((restaurant) => withinSearch(restaurant, searchKeyword));
  }, [restaurantsWithPrediction, searchKeyword]);

  useEffect(() => {
    if (filteredRestaurants.length === 0) {
      setSelectedRestaurantId(null);
      return;
    }

    const hasSelectedRestaurant = filteredRestaurants.some((restaurant) => restaurant.id === selectedRestaurantId);
    if (!hasSelectedRestaurant) {
      setSelectedRestaurantId(filteredRestaurants[0].id);
    }
  }, [filteredRestaurants, selectedRestaurantId]);

  const selected = filteredRestaurants.find((restaurant) => restaurant.id === selectedRestaurantId) ?? filteredRestaurants[0];
  const previewWeather = WEATHER_PREVIEW_SNAPSHOTS[weatherPreviewIndex] ?? weather;
  const weatherLabel = previewWeather ? `${previewWeather.temperatureC}°C - ${previewWeather.summary}` : "Weather unavailable";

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

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-100 text-slate-900">
      <div className="absolute inset-0">
        <Suspense fallback={<div className="h-full w-full bg-slate-100" />}>
          <MapView
            center={center}
            restaurants={filteredRestaurants}
            selectedRestaurantId={selectedRestaurantId}
            onSelectRestaurant={setSelectedRestaurantId}
          />
        </Suspense>
        <WeatherOverlay condition={previewWeather?.condition ?? "cloudy"} />
      </div>

      <aside className="absolute left-4 top-4 bottom-4 z-[1001] hidden w-[370px] rounded-[28px] border border-white/50 bg-white/85 p-4 shadow-2xl backdrop-blur lg:flex lg:flex-col">
        <div className="mb-4">
          <h1 className="text-[32px] font-bold tracking-tight text-slate-900">Hungry Rescue</h1>
          <p className="text-sm text-slate-500">Find restaurants. Skip the wait.</p>
        </div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm text-slate-500">Sort by</p>
          <button type="button" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
            Recommended
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <RestaurantSheet
            restaurants={filteredRestaurants}
            selectedRestaurantId={selectedRestaurantId}
            onSelectRestaurant={setSelectedRestaurantId}
          />
        </div>
      </aside>

      <header className="absolute left-1/2 top-3 z-[1001] -translate-x-1/2">
        <div className="flex max-w-[calc(100vw-1.5rem)] items-center gap-2 overflow-x-auto rounded-full border border-white/60 bg-white/90 p-2 shadow-lg backdrop-blur sm:max-w-[calc(100vw-2rem)]">
          <label className="min-w-[170px]">
            <span className="sr-only">Search restaurants</span>
            <input
              value={searchKeyword}
              onChange={(event) => setSearchKeyword(event.target.value)}
              placeholder="Search"
              className="w-full rounded-full border border-slate-200 bg-white px-3 py-2 text-sm outline-none ring-sky-200 transition focus:border-sky-300 focus:ring-4"
            />
          </label>
          {["All Cuisines", "Open Now", "Any Wait Time", "More Filters"].map((label) => (
            <button key={label} type="button" className="shrink-0 rounded-full px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
              {label}
            </button>
          ))}
        </div>
      </header>

      <section className="absolute right-4 top-24 z-[1001] hidden w-[280px] rounded-3xl border border-white/60 bg-white/90 p-5 shadow-xl backdrop-blur lg:block">
        <h2 className="text-2xl font-bold text-slate-900">Predicted Wait Time</h2>
        <div className="mt-4 space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-600">Low</span>
            <span className="font-semibold text-slate-900">0-15 min</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-600">Medium</span>
            <span className="font-semibold text-slate-900">15-30 min</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-600">High</span>
            <span className="font-semibold text-slate-900">30+ min</span>
          </div>
        </div>
        <p className="mt-5 border-t border-slate-200 pt-3 text-xs text-slate-500">
          Updated just now
          {selected ? ` - ${waitLabel(selected.prediction.waitTimeRange[1])}` : ""}
        </p>
      </section>

      <section className="absolute bottom-4 left-1/2 z-[1001] hidden -translate-x-1/2 rounded-3xl border border-white/60 bg-white/90 px-6 py-4 shadow-xl backdrop-blur lg:flex lg:items-center lg:gap-8">
        <p className="flex items-center gap-2 text-sm text-slate-700">
          {previewWeather ? <WeatherStatusIcon condition={previewWeather.condition} /> : null}
          {weatherLabel}
        </p>
        <p className="text-sm text-slate-700">{trafficSummary}</p>
        <p className="text-sm text-slate-700">Dinner Peak 5 PM - 8 PM</p>
      </section>

      <div className="absolute inset-x-3 bottom-0 top-[76px] z-[1001] lg:hidden pointer-events-none">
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
          <div className="h-[calc(100%-10px)] rounded-t-3xl border border-white/70 bg-white/95 p-3 shadow-2xl backdrop-blur">
            <RestaurantSheet
              restaurants={filteredRestaurants}
              selectedRestaurantId={selectedRestaurantId}
              onSelectRestaurant={setSelectedRestaurantId}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
