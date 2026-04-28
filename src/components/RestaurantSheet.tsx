import type { RestaurantWithPrediction } from "../types";
import { PredictionSummary } from "./PredictionSummary";

type RestaurantSheetProps = {
  restaurants: RestaurantWithPrediction[];
  selectedRestaurantId: string | null;
  onSelectRestaurant: (restaurantId: string) => void;
};

function formatDistance(distanceMeters: number): string {
  if (distanceMeters >= 1000) {
    return `${(distanceMeters / 1000).toFixed(1)} km`;
  }
  return `${distanceMeters} m`;
}

function formatUpdatedTime(lastUpdatedAt: string): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(lastUpdatedAt));
}

export function RestaurantSheet({ restaurants, selectedRestaurantId, onSelectRestaurant }: RestaurantSheetProps) {
  const selectedRestaurant = restaurants.find((restaurant) => restaurant.id === selectedRestaurantId) ?? restaurants[0];

  return (
    <aside className="absolute bottom-0 left-0 right-0 z-[1000] max-h-[48vh] rounded-t-2xl border border-slate-200 bg-slate-50/95 shadow-2xl backdrop-blur lg:bottom-4 lg:left-auto lg:right-4 lg:top-24 lg:max-h-none lg:w-[430px] lg:rounded-2xl">
      <div className="grid h-full grid-rows-[minmax(150px,42%)_1fr] lg:grid-rows-[46%_54%]">
        <section className="overflow-y-auto border-b border-slate-200 p-3">
          <h2 className="text-sm font-semibold tracking-wide text-slate-700">Nearby Restaurants</h2>
          <ul className="mt-3 space-y-2">
            {restaurants.map((restaurant) => {
              const isActive = restaurant.id === selectedRestaurant?.id;
              return (
                <li key={restaurant.id}>
                  <button
                    type="button"
                    onClick={() => onSelectRestaurant(restaurant.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isActive ? "border-sky-400 bg-sky-50" : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-slate-900">{restaurant.name}</p>
                      <span className={`text-xs font-semibold ${restaurant.isOpen ? "text-emerald-600" : "text-slate-500"}`}>
                        {restaurant.isOpen ? "Open" : "Closed"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {restaurant.category} · {formatDistance(restaurant.distanceMeters)} · Rating {restaurant.rating.toFixed(1)}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="overflow-y-auto p-3">
          {selectedRestaurant ? (
            <div className="space-y-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selectedRestaurant.name}</h2>
                <p className="text-sm text-slate-600">
                  Last updated at {formatUpdatedTime(selectedRestaurant.lastUpdatedAt)} · {selectedRestaurant.category}
                </p>
              </div>
              <PredictionSummary prediction={selectedRestaurant.prediction} />
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <h3 className="text-sm font-semibold tracking-wide text-slate-700">Signals</h3>
                <ul className="mt-2 space-y-1 text-sm text-slate-700">
                  {selectedRestaurant.prediction.factors.map((factor) => (
                    <li key={factor}>• {factor}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-600">No restaurant selected.</p>
          )}
        </section>
      </div>
    </aside>
  );
}
