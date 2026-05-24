import type { BusynessLevel, RestaurantWithPrediction } from "../types";

type RestaurantSheetProps = {
  restaurants: RestaurantWithPrediction[];
  selectedRestaurantId: string | null;
  onSelectRestaurant: (restaurantId: string | null) => void;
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
        {restaurants.length === 0 ? (
          <div className="flex h-full min-h-44 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-4 text-center">
            <p className="text-sm font-medium text-slate-600">No restaurants available right now.</p>
          </div>
        ) : null}
        {restaurants.map((restaurant) => {
          const isActive = restaurant.id === selectedRestaurantId;
          const wait = restaurant.prediction.waitTimeRange;
          const orders = restaurant.prediction.ordersAheadRange;

          return (
            <div
              key={restaurant.id}
              onClick={() => onSelectRestaurant(restaurant.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectRestaurant(restaurant.id);
                }
              }}
              role="button"
              tabIndex={0}
              aria-pressed={isActive}
              className={`@container w-full rounded-[20px] border p-3 text-left shadow-[0_10px_28px_rgba(15,23,42,0.10)] transition @min-[520px]:rounded-[22px] @min-[520px]:p-2.5 ${
                isActive ? "border-sky-300 bg-slate-50/95" : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="grid grid-cols-[minmax(0,1fr)_72px] gap-3 @min-[520px]:grid-cols-[minmax(0,1fr)_72px] @min-[520px]:gap-3">
                <div className="min-w-0 py-0.5 @min-[520px]:py-0">
                  <p className="truncate text-[18px] font-extrabold leading-tight text-slate-950 @min-[520px]:text-[12px]">{restaurant.name}</p>
                  <p className="mt-1 truncate text-[12px] font-medium leading-tight text-slate-500 @min-[520px]:mt-1 @min-[520px]:text-[9px]">
                    {restaurant.category} • {formatDistance(restaurant.distanceMeters)}
                  </p>
                  <div className="mt-2 flex items-center gap-2 @min-[520px]:mt-2 @min-[520px]:gap-2">
                    <p className={`flex shrink-0 items-center gap-1.5 text-[15px] font-extrabold leading-none @min-[520px]:gap-1 @min-[520px]:text-[9px] ${levelTone(restaurant.prediction.busynessLevel)}`}>
                      <span className="text-[17px] leading-none @min-[520px]:text-[11px]">•</span>
                        {restaurant.prediction.busynessLevel[0].toUpperCase() + restaurant.prediction.busynessLevel.slice(1)}
                    </p>
                    <p className="truncate text-[11px] font-medium leading-tight text-slate-500 @min-[520px]:text-[9px]">
                      {orders[0]}-{orders[1]} orders ahead
                    </p>
                  </div>
                  <div className="my-2 h-px w-full bg-slate-200 @min-[520px]:my-1.5" />
                  <div className="flex items-end gap-2 @min-[520px]:gap-1.5">
                    <p className="whitespace-nowrap text-[27px] font-extrabold leading-none text-slate-950 @min-[520px]:text-[13px]">{wait[0]}-{wait[1]}</p>
                    <p className="pb-0.5 whitespace-nowrap text-[13px] font-medium leading-tight text-slate-500 @min-[520px]:pb-0 @min-[520px]:text-[9px]">min wait</p>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-3 @min-[520px]:gap-2.5">
                  {restaurant.imageUrl ? (
                    <img
                      src={restaurant.imageUrl}
                      alt={restaurant.name}
                      loading="lazy"
                      className="h-[72px] w-[72px] shrink-0 rounded-[16px] object-cover @min-[520px]:h-[72px] @min-[520px]:w-[72px] @min-[520px]:rounded-[14px]"
                    />
                  ) : (
                    <div className={`h-[72px] w-[72px] shrink-0 rounded-[16px] bg-gradient-to-br @min-[520px]:h-[72px] @min-[520px]:w-[72px] @min-[520px]:rounded-[14px] ${thumbnailStyle(restaurant.id)}`} />
                  )}
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectRestaurant(isActive ? null : restaurant.id);
                    }}
                    className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[2px] rotate-45 border transition @min-[520px]:h-8 @min-[520px]:w-8 ${
                      isActive
                        ? "border-cyan-700 bg-white text-cyan-700"
                        : "border-cyan-600 bg-cyan-600 text-white hover:border-cyan-700 hover:bg-cyan-700"
                    }`}
                    aria-label={isActive ? `Cancel navigation to ${restaurant.name}` : `Start navigation to ${restaurant.name}`}
                  >
                    <svg viewBox="0 0 24 24" className="h-6.5 w-6.5 -rotate-45 @min-[520px]:h-6 @min-[520px]:w-6" aria-hidden="true">
                      <path
                        d="M8 8v8h8M16 8v4h-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path d="M17.8 8 16 6.2 14.2 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
