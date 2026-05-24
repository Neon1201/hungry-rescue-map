import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { RestaurantSheet } from "./components/RestaurantSheet";
import { WeatherOverlay } from "./components/WeatherOverlay";
import { buildPrediction } from "./services/predictionService";
import { searchLocationSuggestions, type LocationSuggestion } from "./services/locationSearchService";
import { fetchNearbyRestaurants } from "./services/restaurantService";
import { fetchTrafficSnapshot, type TrafficSnapshot } from "./services/trafficService";
import { fetchCurrentWeather, type WeatherCondition, type WeatherSnapshot } from "./services/weatherService";
import { fetchRouteCoordinates } from "./services/routingService";
import type { Coordinates, Restaurant, RestaurantWithPrediction } from "./types";

const MapView = lazy(() => import("./components/MapView").then((module) => ({ default: module.MapView })));

const DEFAULT_MAP_CENTER: Coordinates = {
  lat: 37.7749,
  lng: -122.4194
};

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

function isSameCenter(current: Coordinates, next: Coordinates): boolean {
  return Math.abs(current.lat - next.lat) < 0.000001 && Math.abs(current.lng - next.lng) < 0.000001;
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

export default function App() {
  const [center, setCenter] = useState<Coordinates>(DEFAULT_MAP_CENTER);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [traffic, setTraffic] = useState<TrafficSnapshot | null>(null);
  const [trafficSummary, setTrafficSummary] = useState("Moderate traffic");
  const [locationQuery, setLocationQuery] = useState("");
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [isSuggestionOpen, setIsSuggestionOpen] = useState(false);
  const [isSearchingSuggestions, setIsSearchingSuggestions] = useState(false);
  const [locationSearchError, setLocationSearchError] = useState<string | null>(null);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [sheetState, setSheetState] = useState<"peek" | "half" | "full">("peek");
  const [isCuisineMenuOpen, setIsCuisineMenuOpen] = useState(false);
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);
  const [isWaitTimeMenuOpen, setIsWaitTimeMenuOpen] = useState(false);
  const [selectedWaitLevels, setSelectedWaitLevels] = useState<Array<"low" | "medium" | "high">>([]);
  const [routeCoordinates, setRouteCoordinates] = useState<Coordinates[]>([]);
  const cuisineFilterRef = useRef<HTMLDivElement | null>(null);
  const waitTimeFilterRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const dragStartOffset = useRef(0);
  const [dragOffset, setDragOffset] = useState(0);
  const suggestionRequestId = useRef(0);
  const suppressSuggestionFetchRef = useRef(false);
  const hasLocationQuery = locationQuery.trim().length > 0;

  const handleLocationChange = useCallback((nextCenter: Coordinates) => {
    setCenter((currentCenter) => (isSameCenter(currentCenter, nextCenter) ? currentCenter : nextCenter));
  }, []);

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
          setTraffic(currentTraffic);
          setTrafficSummary(
            `${trafficLabel(currentTraffic.status)} · ${currentTraffic.currentSpeedKph}/${currentTraffic.freeFlowSpeedKph} km/h`
          );
        }
      } catch {
        if (!cancelled) {
          setTraffic(null);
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
      prediction: buildPrediction(restaurant, { weather, traffic })
    }));
  }, [restaurants, traffic, weather]);

  const availableCuisines = useMemo<string[]>(() => {
    return Array.from(new Set(restaurantsWithPrediction.map((restaurant) => restaurant.category))).sort((a, b) => a.localeCompare(b));
  }, [restaurantsWithPrediction]);

  const filteredRestaurantsWithPrediction = useMemo<RestaurantWithPrediction[]>(() => {
    let filtered = restaurantsWithPrediction;

    if (selectedCuisines.length > 0) {
      filtered = filtered.filter((restaurant) => selectedCuisines.includes(restaurant.category));
    }

    if (selectedWaitLevels.length > 0) {
      filtered = filtered.filter((restaurant) => selectedWaitLevels.includes(restaurant.prediction.busynessLevel));
    }

    return filtered;
  }, [restaurantsWithPrediction, selectedCuisines, selectedWaitLevels]);

  const selectedRestaurant = useMemo(
    () => filteredRestaurantsWithPrediction.find((restaurant) => restaurant.id === selectedRestaurantId) ?? null,
    [filteredRestaurantsWithPrediction, selectedRestaurantId]
  );

  useEffect(() => {
    if (filteredRestaurantsWithPrediction.length === 0) {
      setSelectedRestaurantId(null);
      return;
    }

    const hasSelectedRestaurant = filteredRestaurantsWithPrediction.some((restaurant) => restaurant.id === selectedRestaurantId);
    if (!hasSelectedRestaurant) {
      setSelectedRestaurantId(null);
    }
  }, [filteredRestaurantsWithPrediction, selectedRestaurantId]);

  const executeLocationSearch = useCallback(async () => {
    const query = locationQuery.trim();
    if (query.length < 2) {
      setLocationSuggestions([]);
      setIsSuggestionOpen(false);
      setIsSearchingSuggestions(false);
      return;
    }

    const requestId = suggestionRequestId.current + 1;
    suggestionRequestId.current = requestId;
    setIsSearchingSuggestions(true);
    setLocationSearchError(null);
    setIsSuggestionOpen(true);

    try {
      const suggestions = await searchLocationSuggestions(query, center);
      if (suggestionRequestId.current !== requestId) {
        return;
      }

      setLocationSuggestions(suggestions);
      setIsSuggestionOpen(true);
      if (suggestions.length === 0) {
        setLocationSearchError("Location not found");
      }
    } catch {
      if (suggestionRequestId.current !== requestId) {
        return;
      }
      setLocationSuggestions([]);
      setIsSuggestionOpen(false);
      setLocationSearchError("Search failed");
    } finally {
      if (suggestionRequestId.current === requestId) {
        setIsSearchingSuggestions(false);
      }
    }
  }, [center, locationQuery]);

  useEffect(() => {
    if (suppressSuggestionFetchRef.current) {
      setIsSuggestionOpen(false);
      setIsSearchingSuggestions(false);
      return;
    }

    const query = locationQuery.trim();
    if (query.length < 2) {
      setLocationSuggestions([]);
      setIsSuggestionOpen(false);
      setIsSearchingSuggestions(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      await executeLocationSearch();
    }, 120);

    return () => {
      window.clearTimeout(timer);
    };
  }, [center, executeLocationSearch, locationQuery]);

  useEffect(() => {
    if (!isCuisineMenuOpen && !isWaitTimeMenuOpen) {
      return;
    }

    const handlePointerDownOutside = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      const clickedCuisineFilter = cuisineFilterRef.current?.contains(target) ?? false;
      const clickedWaitTimeFilter = waitTimeFilterRef.current?.contains(target) ?? false;

      if (!clickedCuisineFilter) {
        setIsCuisineMenuOpen(false);
      }
      if (!clickedWaitTimeFilter) {
        setIsWaitTimeMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDownOutside);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDownOutside);
    };
  }, [isCuisineMenuOpen, isWaitTimeMenuOpen]);

  useEffect(() => {
    if (restaurantsWithPrediction.length === 0) {
      setIsCuisineMenuOpen(false);
      setSelectedCuisines([]);
    }
  }, [restaurantsWithPrediction.length]);

  useEffect(() => {
    if (!selectedRestaurant) {
      setRouteCoordinates([]);
      return;
    }

    const destination = selectedRestaurant.position;
    let cancelled = false;

    async function loadRoute() {
      try {
        const coordinates = await fetchRouteCoordinates(center, destination);
        if (!cancelled) {
          setRouteCoordinates(coordinates);
        }
      } catch {
        if (!cancelled) {
          setRouteCoordinates([]);
        }
      }
    }

    void loadRoute();
    return () => {
      cancelled = true;
    };
  }, [center, selectedRestaurant]);

  const applyLocationSuggestion = (suggestion: LocationSuggestion) => {
    suppressSuggestionFetchRef.current = true;
    setLocationQuery(suggestion.address);
    setLocationSuggestions([]);
    setIsSuggestionOpen(false);
    setLocationSearchError(null);
    handleLocationChange(suggestion.position);
  };

  const weatherLabel = weather ? `${weather.temperatureC}°C - ${weather.summary}` : "Weather unavailable";
  const cuisineFilterLabel = selectedCuisines.length === 0 ? "All Cuisines" : `Cuisines (${selectedCuisines.length})`;
  const waitTimeFilterLabel = selectedWaitLevels.length === 0 ? "Any Busyness Level" : `Busyness (${selectedWaitLevels.length})`;
  const isCuisineFilterDisabled = restaurantsWithPrediction.length === 0;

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
            restaurants={filteredRestaurantsWithPrediction}
            selectedRestaurantId={selectedRestaurantId}
            routeCoordinates={routeCoordinates}
            onSelectRestaurant={setSelectedRestaurantId}
            onLocationChange={handleLocationChange}
          />
        </Suspense>
        <WeatherOverlay condition={weather?.condition ?? "cloudy"} />
      </div>

      <aside id="restaurant-panel" className="absolute left-4 top-4 bottom-4 z-[1001] hidden w-[370px] rounded-[28px] border border-white/50 bg-white/85 p-4 shadow-2xl backdrop-blur lg:flex lg:flex-col">
        <div className="mb-4">
          <h1 className="text-[32px] font-bold tracking-tight text-slate-900">Hungry Rescue</h1>
          <p className="text-sm text-slate-500">Find restaurants. Skip the wait.</p>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <p className="text-sm text-slate-500">Filer</p>
          <div ref={cuisineFilterRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={isCuisineMenuOpen ? "true" : "false"}
              disabled={isCuisineFilterDisabled}
              onClick={() => setIsCuisineMenuOpen((current) => !current)}
              className={`shrink-0 rounded-full border px-3 py-2 text-sm transition ${
                isCuisineMenuOpen || selectedCuisines.length > 0
                  ? "border-sky-300 bg-sky-50 text-sky-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              } ${isCuisineFilterDisabled ? "cursor-not-allowed opacity-50 hover:bg-white" : ""}`}
            >
              {cuisineFilterLabel}
            </button>
            {isCuisineMenuOpen ? (
              <div className="absolute left-0 top-full z-10 mt-2 min-w-44 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg" role="menu">
                {availableCuisines.map((cuisine) => (
                  <label key={cuisine} className="flex cursor-pointer items-center gap-2 py-1.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={selectedCuisines.includes(cuisine)}
                      onChange={(event) => {
                        setSelectedCuisines((current) => {
                          if (event.target.checked) {
                            return [...current, cuisine];
                          }
                          return current.filter((value) => value !== cuisine);
                        });
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>{cuisine}</span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>
          <div ref={waitTimeFilterRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={isWaitTimeMenuOpen ? "true" : "false"}
              onClick={() => setIsWaitTimeMenuOpen((current) => !current)}
              className={`shrink-0 rounded-full border px-3 py-2 text-sm transition ${
                isWaitTimeMenuOpen || selectedWaitLevels.length > 0
                  ? "border-sky-300 bg-sky-50 text-sky-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {waitTimeFilterLabel}
            </button>
            {isWaitTimeMenuOpen ? (
              <div className="absolute left-0 top-full z-10 mt-2 min-w-44 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg" role="menu">
                {[
                  { label: "Low", value: "low" as const },
                  { label: "Medium", value: "medium" as const },
                  { label: "High", value: "high" as const }
                ].map((level) => (
                  <label key={level.value} className="flex cursor-pointer items-center gap-2 py-1.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={selectedWaitLevels.includes(level.value)}
                      onChange={(event) => {
                        setSelectedWaitLevels((current) => {
                          if (event.target.checked) {
                            return [...current, level.value];
                          }
                          return current.filter((value) => value !== level.value);
                        });
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>{level.label}</span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="min-h-0 flex-1">
          <RestaurantSheet
            restaurants={filteredRestaurantsWithPrediction}
            selectedRestaurantId={selectedRestaurantId}
            onSelectRestaurant={setSelectedRestaurantId}
          />
        </div>
      </aside>

      <header id="location-search-overlay" className="absolute left-1/2 top-3 z-[1001] -translate-x-1/2">
        <div className="relative max-w-[calc(100vw-1.5rem)] sm:max-w-[calc(100vw-2rem)]">
          <div className="flex items-center gap-2 overflow-x-auto rounded-full border border-white/60 bg-white/90 p-2 shadow-lg backdrop-blur">
            <label className="relative min-w-[260px] sm:min-w-[340px]">
              <span className="sr-only">Search location</span>
              <button
                type="button"
                aria-label="Search location"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  suppressSuggestionFetchRef.current = false;
                  void executeLocationSearch();
                }}
                className={`absolute top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-700 transition-all duration-200 hover:bg-slate-100 ${
                  hasLocationQuery ? "right-10" : "right-2"
                }`}
              >
                <SearchIcon />
              </button>
              <input
                value={locationQuery}
                onChange={(event) => {
                  suppressSuggestionFetchRef.current = false;
                  setLocationQuery(event.target.value);
                  if (locationSearchError) {
                    setLocationSearchError(null);
                  }
                }}
                placeholder="Search location"
                aria-invalid={locationSearchError ? "true" : "false"}
                aria-expanded={isSuggestionOpen ? "true" : "false"}
                aria-autocomplete="list"
                onFocus={() => {
                  if (locationSuggestions.length > 0) {
                    setIsSuggestionOpen(true);
                  }
                }}
                onBlur={() => {
                  window.setTimeout(() => setIsSuggestionOpen(false), 120);
                }}
                className="w-full rounded-full border border-slate-200 bg-white py-2 pl-3 pr-20 text-sm outline-none ring-sky-200 transition focus:border-sky-300 focus:ring-4"
              />
              <button
                type="button"
                aria-label="Clear location search"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  suppressSuggestionFetchRef.current = false;
                  setLocationQuery("");
                  setLocationSuggestions([]);
                  setIsSuggestionOpen(false);
                  setLocationSearchError(null);
                  setIsSearchingSuggestions(false);
                }}
                className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-700 transition-all duration-200 hover:bg-slate-100 ${
                  hasLocationQuery ? "scale-100 opacity-100" : "pointer-events-none scale-75 opacity-0"
                }`}
              >
                <CloseIcon />
              </button>
            </label>
          </div>
          {isSuggestionOpen && (isSearchingSuggestions || locationSuggestions.length > 0) ? (
            <ul className="absolute left-0 right-0 mt-2 max-h-64 overflow-y-auto rounded-2xl border border-white/70 bg-white/95 p-1 shadow-xl backdrop-blur">
              {isSearchingSuggestions ? (
                <li className="px-3 py-2 text-sm text-slate-600">Searching...</li>
              ) : null}
              {locationSuggestions.map((suggestion) => (
                <li key={suggestion.id}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => applyLocationSuggestion(suggestion)}
                    className="w-full rounded-xl px-3 py-2 text-left hover:bg-slate-100 focus:bg-slate-100 focus:outline-none"
                  >
                    <p className="text-sm font-semibold text-slate-900">{suggestion.name}</p>
                    <p className="text-xs text-slate-600">{suggestion.address}</p>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {locationSearchError ? (
          <p className="mt-2 rounded-lg bg-white/90 px-3 py-1 text-xs text-rose-600 shadow-sm">{locationSearchError}</p>
        ) : null}
      </header>

      <section className="absolute bottom-4 left-1/2 z-[1001] hidden -translate-x-1/2 rounded-3xl border border-white/60 bg-white/90 px-6 py-4 shadow-xl backdrop-blur lg:flex lg:items-center lg:gap-8">
        <p className="flex items-center gap-2 text-sm text-slate-700">
          {weather ? <WeatherStatusIcon condition={weather.condition} /> : null}
          {weatherLabel}
        </p>
        <p className="text-sm text-slate-700">{trafficSummary}</p>
        <p className="text-sm text-slate-700">Dinner Peak 5 PM - 8 PM</p>
      </section>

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
          <div className="h-[calc(100%-10px)] rounded-t-3xl border border-white/70 bg-white/95 p-3 shadow-2xl backdrop-blur">
            <RestaurantSheet
              restaurants={filteredRestaurantsWithPrediction}
              selectedRestaurantId={selectedRestaurantId}
              onSelectRestaurant={setSelectedRestaurantId}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
