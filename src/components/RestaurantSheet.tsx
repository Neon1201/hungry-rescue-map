import type { BusynessLevel, RestaurantWithPrediction } from "../types";

type RestaurantSheetProps = {
  restaurants: RestaurantWithPrediction[];
  selectedRestaurantId: string | null;
  onSelectRestaurant: (restaurantId: string) => void;
};

function formatDistance(distanceMeters: number): string {
  return `${(distanceMeters / 1000).toFixed(1)} mi`;
}

function levelTone(level: BusynessLevel): string {
  if (level === "high") {
    return "text-orange-500";
  }
  if (level === "medium") {
    return "text-amber-500";
  }
  return "text-emerald-500";
}

function thumbnailStyle(id: string): string {
  const styles = [
    "from-amber-400 to-orange-500",
    "from-sky-400 to-indigo-500",
    "from-emerald-400 to-teal-500",
    "from-red-400 to-rose-500",
    "from-violet-400 to-fuchsia-500"
  ];
  const idx = id.charCodeAt(id.length - 1) % styles.length;
  return styles[idx];
}

export function RestaurantSheet({ restaurants, selectedRestaurantId, onSelectRestaurant }: RestaurantSheetProps) {
  return (
    <section className="h-full rounded-[24px] border border-slate-200/80 bg-white/95 p-3 shadow-2xl backdrop-blur">
      <div className="space-y-3 overflow-y-auto pr-1 h-full">
        {restaurants.map((restaurant) => {
          const isActive = restaurant.id === selectedRestaurantId;
          const wait = restaurant.prediction.waitTimeRange;
          const orders = restaurant.prediction.ordersAheadRange;

          return (
            <button
              key={restaurant.id}
              type="button"
              onClick={() => onSelectRestaurant(restaurant.id)}
              className={`w-full rounded-2xl border p-2.5 text-left transition ${
                isActive ? "border-sky-300 bg-sky-50" : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex gap-3">
                {restaurant.imageUrl ? (
                  <img
                    src={restaurant.imageUrl}
                    alt={restaurant.name}
                    loading="lazy"
                    className="h-20 w-20 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <div className={`h-20 w-20 shrink-0 rounded-xl bg-gradient-to-br ${thumbnailStyle(restaurant.id)}`} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-base font-semibold text-slate-900">{restaurant.name}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${restaurant.isOpen ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                      {restaurant.isOpen ? "Open" : "Closed"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {restaurant.category} - {formatDistance(restaurant.distanceMeters)} - Rating {restaurant.rating.toFixed(1)}
                  </p>
                  <div className="mt-2 flex items-end justify-between">
                    <div>
                      <p className={`text-2xl font-bold leading-none ${levelTone(restaurant.prediction.busynessLevel)}`}>
                        {restaurant.prediction.busynessLevel[0].toUpperCase() + restaurant.prediction.busynessLevel.slice(1)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {orders[0]}-{orders[1]} orders ahead
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-bold tracking-tight text-slate-900">{wait[0]}-{wait[1]}</p>
                      <p className="text-xs text-slate-500">min wait</p>
                    </div>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
        <button type="button" className="w-full rounded-xl border border-dashed border-slate-300 py-2 text-sm font-semibold text-sky-600">
          Show more restaurants
        </button>
      </div>
    </section>
  );
}
