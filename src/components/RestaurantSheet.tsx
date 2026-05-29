import { displayCategory } from "../services/categoryDisplayService";
import type { BusynessLevel, RestaurantWithPrediction } from "../types";

type RestaurantSheetProps = {
  restaurants: RestaurantWithPrediction[];
  selectedRestaurantId: string | null;
  onSelectRestaurant: (restaurantId: string | null) => void;
};

function levelAccent(level: BusynessLevel): string {
  if (level === "high") {
    return "#F54800";
  }
  if (level === "medium") {
    return "#F2B800";
  }
  return "#1F6EF2";
}

function formatDistance(distanceMeters: number): string {
  return `${(distanceMeters / 1609.344).toFixed(1)} mi`;
}

function ratingLabel(provider: RestaurantWithPrediction["provider"]): string {
  if (provider === "google-cache") {
    return "Google";
  }
  return provider === "auckland-synthetic" ? "Synthetic" : "Google";
}

function OrdersIcon({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        d="M5.4 8.2h9.4l-2.1 2.3c-.7.8-.2 2 .9 2h.5c1.4 0 2.6-1 2.8-2.4l.1-.5h2.2v10.1H5.4V8.2Z"
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
      <path d="M7.3 8.2 11 6h8.2v3.6M8.3 14.2v3.1M10.5 14.2v3.1M13.6 14.1l-.5 3.2" fill="none" stroke={color} strokeLinecap="round" strokeWidth="1.7" />
    </svg>
  );
}

function WaitIcon({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d="M12 4a8 8 0 1 0 7.2 11.5" fill="none" stroke={color} strokeLinecap="round" strokeWidth="1.8" />
      <path d="M12 7v5h5" fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" />
      <path d="M7.2 7.2 6.1 6.1M4.4 12H2.8M7.2 16.8l-1.1 1.1M12 4V2.6M16.8 7.2l1.1-1.1" fill="none" stroke={color} strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

function RatingIcon({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        d="m12 3.7 2.3 4.7 5.2.7-3.8 3.7.9 5.2-4.6-2.4L7.4 18l.9-5.2-3.8-3.7 5.2-.7L12 3.7Z"
        fill={color}
      />
    </svg>
  );
}

export function RestaurantSheet({ restaurants, selectedRestaurantId, onSelectRestaurant }: RestaurantSheetProps) {
  return (
    <section className="h-full rounded-[24px] border border-slate-200/80 bg-white/95 p-2.5 shadow-2xl backdrop-blur">
      <div className="h-full space-y-3 overflow-y-auto pr-1">
        {restaurants.length === 0 ? (
          <div className="flex h-full min-h-44 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-4 text-center">
            <p className="text-sm font-medium text-slate-600">No restaurants available right now.</p>
          </div>
        ) : null}
        {restaurants.map((restaurant) => {
          const isActive = restaurant.id === selectedRestaurantId;
          const wait = restaurant.prediction.waitTimeRange;
          const orders = restaurant.prediction.ordersAheadRange;
          const ordersMidpoint = Math.round((orders[0] + orders[1]) / 2);
          const categoryLabel = displayCategory(restaurant.category);
          const accent = levelAccent(restaurant.prediction.busynessLevel);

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
              style={{ borderLeftColor: accent, borderLeftWidth: "5px" }}
              className={`w-full rounded-[18px] border p-3 text-left shadow-[0_10px_28px_rgba(15,23,42,0.08)] transition ${
                isActive ? "bg-slate-50/95" : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <p className="truncate text-[18px] font-black leading-tight" style={{ color: accent }}>
                {restaurant.name}
              </p>
              <p className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-[12px] font-bold leading-tight text-slate-500">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: accent }} />
                <span className="truncate">{categoryLabel}</span>
                <span className="shrink-0">- {formatDistance(restaurant.distanceMeters)}</span>
              </p>
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <OrdersIcon color={accent} />
                    <p className="truncate text-[9px] font-black uppercase text-slate-500">Orders</p>
                  </div>
                  <p className="shrink-0 text-[20px] font-black leading-none text-slate-950">{ordersMidpoint}</p>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <WaitIcon color={accent} />
                    <p className="truncate text-[9px] font-black uppercase text-slate-500">Wait</p>
                  </div>
                  <p className="shrink-0 text-[20px] font-black leading-none text-slate-950">{wait[0]}-{wait[1]}</p>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <RatingIcon color={accent} />
                    <p className="truncate text-[9px] font-black uppercase text-slate-500">{ratingLabel(restaurant.provider)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[20px] font-black leading-none" style={{ color: accent }}>
                      {restaurant.rating.toFixed(1)}
                    </p>
                    <p className="mt-0.5 max-w-20 truncate text-[9px] font-bold text-slate-500">
                      {restaurant.userRatingCount ? `${restaurant.userRatingCount.toLocaleString()} ratings` : "rating"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
