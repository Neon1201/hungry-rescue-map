import type { WaitPrediction } from "../types";

type PredictionSummaryProps = {
  prediction: WaitPrediction;
};

function levelBadgeClass(level: WaitPrediction["busynessLevel"]): string {
  if (level === "high") {
    return "bg-red-100 text-red-700";
  }
  if (level === "medium") {
    return "bg-amber-100 text-amber-700";
  }
  return "bg-emerald-100 text-emerald-700";
}

export function PredictionSummary({ prediction }: PredictionSummaryProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold tracking-wide text-slate-700">Prediction</h3>
        <span className={`rounded-full px-2 py-1 text-xs font-semibold uppercase ${levelBadgeClass(prediction.busynessLevel)}`}>
          {prediction.busynessLevel}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-slate-500">Wait Time</dt>
          <dd className="font-semibold text-slate-900">
            {prediction.waitTimeRange[0]}-{prediction.waitTimeRange[1]} min
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Orders Ahead</dt>
          <dd className="font-semibold text-slate-900">
            {prediction.ordersAheadRange[0]}-{prediction.ordersAheadRange[1]}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-slate-500">Recommended Ordering Time</dt>
          <dd className="font-semibold text-slate-900">{prediction.recommendedOrderTime}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-slate-500">Confidence</dt>
          <dd className="font-semibold text-slate-900">{Math.round(prediction.confidence * 100)}%</dd>
        </div>
      </dl>
    </div>
  );
}
