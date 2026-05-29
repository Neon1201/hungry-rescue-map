import { recommendedDishesForRestaurant } from "../services/recommendedDishService";
import { displayCategory } from "../services/categoryDisplayService";
import type { BusynessLevel, RestaurantWithPrediction, RouteSummary } from "../types";

type RestaurantDetailPanelProps = {
  restaurant: RestaurantWithPrediction | null;
  routeSummary: RouteSummary | null;
  routeStatus?: "idle" | "loading" | "ready" | "error";
  onClear: () => void;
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

function formatLevel(level: BusynessLevel): string {
  return level[0].toUpperCase() + level.slice(1);
}

function levelTone(level: BusynessLevel): string {
  if (level === "high") {
    return "bg-[#F54800]/10 text-[#F54800] border-[#F54800]/50";
  }
  if (level === "medium") {
    return "bg-[#FFD436]/25 text-[#8A6729] border-[#FFD436]";
  }
  return "bg-[#1F6EF2]/10 text-[#1F6EF2] border-[#1F6EF2]/50";
}

function routeStatusLabel(routeSummary: RouteSummary | null, routeStatus: RestaurantDetailPanelProps["routeStatus"]): string {
  if (routeStatus === "loading") {
    return "Calculating route...";
  }
  if (routeStatus === "error") {
    return "Route unavailable";
  }
  if (!routeSummary) {
    return "Route pending";
  }

  const delay = routeSummary.trafficDelayMinutes > 0 ? ` +${routeSummary.trafficDelayMinutes} min traffic` : " no delay";
  return `${routeSummary.durationMinutes} min drive - ${delay}`;
}

function ratingSourceLabel(provider: RestaurantWithPrediction["provider"]): string {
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

export function RestaurantDetailPanel({ restaurant, routeSummary, routeStatus = "idle", onClear }: RestaurantDetailPanelProps) {
  if (!restaurant) {
    return (
      <section className="rounded-[22px] border border-dashed border-slate-300 bg-white/86 p-4 shadow-lg backdrop-blur">
        <p className="text-sm font-bold text-slate-900">Select a restaurant</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">Click any map bar or restaurant card to see queue details and route traffic.</p>
      </section>
    );
  }

  const wait = restaurant.prediction.waitTimeRange;
  const orders = restaurant.prediction.ordersAheadRange;
  const dishes = recommendedDishesForRestaurant(restaurant);
  const ordersMidpoint = Math.round((orders[0] + orders[1]) / 2);
  const categoryLabel = displayCategory(restaurant.category);
  const accent = levelAccent(restaurant.prediction.busynessLevel);

  return (
    <section
      className="max-h-full overflow-y-auto rounded-[22px] border bg-white/95 p-4 shadow-[0_24px_70px_rgba(15,23,42,0.26)] backdrop-blur"
      style={{ borderColor: `${accent}66` }}
    >
      <div className="mb-3 h-1.5 w-20 rounded-full" style={{ background: accent }} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-2xl font-black leading-tight" style={{ color: accent }}>
            {restaurant.name}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: accent }} />
              {categoryLabel}
            </span>
            <span>-</span>
            <span>{formatDistance(restaurant.distanceMeters)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100"
          aria-label="Close restaurant details"
        >
          x
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-1.5">
            <WaitIcon color={accent} />
            <p className="text-[10px] font-black uppercase text-slate-500">Wait</p>
          </div>
          <div className="mt-1 flex items-end gap-1.5">
            <p className="text-[34px] font-black leading-none text-slate-950">{wait[0]}-{wait[1]}</p>
            <p className="pb-1 text-xs font-bold text-slate-500">min</p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-1.5">
            <OrdersIcon color={accent} />
            <p className="text-[10px] font-black uppercase text-slate-500">Orders Ahead</p>
          </div>
          <div className="mt-1 flex items-end gap-1.5">
            <p className="text-[34px] font-black leading-none text-slate-950">{ordersMidpoint}</p>
            <p className="pb-1 text-xs font-bold text-slate-500">{orders[0]}-{orders[1]}</p>
          </div>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="flex items-center gap-1">
            <RatingIcon color={accent} />
            <p className="text-[10px] font-bold uppercase text-slate-500">{ratingSourceLabel(restaurant.provider)}</p>
          </div>
          <p className="text-lg font-black" style={{ color: accent }}>
            {restaurant.rating.toFixed(1)}
          </p>
          <p className="truncate text-[10px] font-semibold text-slate-500">
            {restaurant.userRatingCount ? `${restaurant.userRatingCount.toLocaleString()} ratings` : "rating"}
          </p>
        </div>
        <div className={`rounded-xl border px-3 py-2 ${levelTone(restaurant.prediction.busynessLevel)}`}>
          <p className="text-[10px] font-bold uppercase opacity-75">Busy</p>
          <p className="text-lg font-black">{restaurant.prediction.busynessLevel === "high" ? "Very busy" : formatLevel(restaurant.prediction.busynessLevel)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-bold uppercase text-slate-500">Predicted demand</p>
          <p className="text-lg font-black text-slate-950">{restaurant.prediction.demandScore}%</p>
          <p className="truncate text-[10px] font-semibold text-slate-500">predicted</p>
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase text-slate-500">Route ETA</p>
            <p className="mt-1 text-sm font-black text-slate-950">{routeStatusLabel(routeSummary, routeStatus)}</p>
          </div>
          <div className="grid h-11 w-11 place-items-center rounded-full text-white shadow-lg" style={{ background: accent }}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" />
            </svg>
          </div>
        </div>
        <p className="mt-2 text-xs font-semibold text-slate-500">
          {routeStatus === "error" ? "Check Google Routes or TomTom routing credentials, then select the restaurant again." : restaurant.prediction.recommendedOrderTime}
        </p>
      </div>

      <div className="mt-4">
        <p className="text-xs font-black uppercase text-slate-500">Recommended dishes</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {dishes.map((dish) => (
            <div key={dish.name} className="rounded-2xl border border-slate-200 bg-white px-3 py-3">
              <p className="line-clamp-2 text-[12px] font-black leading-tight" style={{ color: accent }}>
                {dish.name}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="text-xs font-black uppercase text-slate-500">Why this prediction</p>
        <div className="mt-2 space-y-1.5">
          {restaurant.prediction.factors.slice(0, 4).map((factor) => (
            <p key={factor} className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-medium leading-5 text-slate-600">
              {factor}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
