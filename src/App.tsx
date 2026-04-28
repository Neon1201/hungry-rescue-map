import { useEffect, useMemo, useState } from "react";
import { MapView } from "./components/MapView";
import { RestaurantSheet } from "./components/RestaurantSheet";
import { DEFAULT_DEMO_CENTER, buildMockRestaurants } from "./data/mockRestaurants";
import { buildPrediction } from "./services/predictionService";
import type { Coordinates, RestaurantWithPrediction } from "./types";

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

export default function App() {
  const [center, setCenter] = useState<Coordinates>(DEFAULT_DEMO_CENTER);
  const [searchKeyword, setSearchKeyword] = useState("");
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      return;
    }

    // Location permission failures should never block the map; the app keeps a fixed demo center.
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCenter({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
      },
      () => {
        setCenter(DEFAULT_DEMO_CENTER);
      },
      {
        enableHighAccuracy: false,
        timeout: 4000
      }
    );
  }, []);

  const restaurants = useMemo<RestaurantWithPrediction[]>(() => {
    return buildMockRestaurants(center).map((restaurant) => ({
      ...restaurant,
      prediction: buildPrediction(restaurant)
    }));
  }, [center]);

  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((restaurant) => withinSearch(restaurant, searchKeyword));
  }, [restaurants, searchKeyword]);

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

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-50 text-slate-900">
      <div className="absolute inset-0">
        <MapView
          center={center}
          restaurants={filteredRestaurants}
          selectedRestaurantId={selectedRestaurantId}
          onSelectRestaurant={setSelectedRestaurantId}
        />
      </div>

      <header className="pointer-events-none absolute left-0 right-0 top-0 z-[1001] p-4">
        <div className="pointer-events-auto mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-lg font-bold">Hungry Rescue Map</h1>
              <p className="text-sm text-slate-600">Find nearby restaurants and estimate your wait before ordering.</p>
            </div>
            <span className="text-xs font-semibold uppercase text-slate-500">MVP Demo</span>
          </div>

          <label className="mt-3 block">
            <span className="sr-only">Search restaurants</span>
            <input
              value={searchKeyword}
              onChange={(event) => setSearchKeyword(event.target.value)}
              placeholder="Search restaurants or categories"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none ring-sky-200 transition focus:border-sky-400 focus:ring-4"
            />
          </label>
        </div>
      </header>

      <RestaurantSheet
        restaurants={filteredRestaurants}
        selectedRestaurantId={selectedRestaurantId}
        onSelectRestaurant={setSelectedRestaurantId}
      />
    </div>
  );
}
