import type { Coordinates } from "../types";

export type TrafficSnapshot = {
  status: "light" | "moderate" | "heavy" | "closed";
  currentSpeedKph: number;
  freeFlowSpeedKph: number;
  confidence: number;
};

type TomTomFlowResponse = {
  flowSegmentData?: {
    currentSpeed?: number;
    freeFlowSpeed?: number;
    confidence?: number;
    roadClosure?: boolean;
  };
};

const TOMTOM_FLOW_ENDPOINT = "/api/tomtom/traffic/flow-segment";

function toStatus(currentSpeed: number, freeFlowSpeed: number, roadClosure?: boolean): TrafficSnapshot["status"] {
  if (roadClosure) {
    return "closed";
  }
  if (freeFlowSpeed <= 0) {
    return "moderate";
  }

  const speedRatio = currentSpeed / freeFlowSpeed;
  if (speedRatio >= 0.8) {
    return "light";
  }
  if (speedRatio >= 0.5) {
    return "moderate";
  }
  return "heavy";
}

export async function fetchTrafficSnapshot(center: Coordinates): Promise<TrafficSnapshot> {
  const url = new URL(TOMTOM_FLOW_ENDPOINT, window.location.origin);
  url.searchParams.set("point", `${center.lat},${center.lng}`);
  url.searchParams.set("unit", "kmph");

  const response = await fetch(url.toString(), { method: "GET" });
  if (!response.ok) {
    throw new Error(`TomTom Traffic request failed: ${response.status}`);
  }

  const data = (await response.json()) as TomTomFlowResponse;
  const segment = data.flowSegmentData;
  const currentSpeed = segment?.currentSpeed;
  const freeFlowSpeed = segment?.freeFlowSpeed;
  if (typeof currentSpeed !== "number" || typeof freeFlowSpeed !== "number") {
    throw new Error("TomTom Traffic missing speed fields.");
  }

  return {
    status: toStatus(currentSpeed, freeFlowSpeed, segment?.roadClosure),
    currentSpeedKph: Math.round(currentSpeed),
    freeFlowSpeedKph: Math.round(freeFlowSpeed),
    confidence: typeof segment?.confidence === "number" ? segment.confidence : 0
  };
}
