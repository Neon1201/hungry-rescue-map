import { useEffect, useRef, useState } from "react";
import maplibregl, { type Map as MapLibreMap, type Marker as MapLibreMarker } from "maplibre-gl";
import type { Coordinates, RestaurantWithPrediction } from "../types";

type MapViewProps = {
  center: Coordinates;
  restaurants: RestaurantWithPrediction[];
  selectedRestaurantId: string | null;
  onSelectRestaurant: (restaurantId: string) => void;
  onLocationChange: (center: Coordinates) => void;
};

const CENTER_SOURCE_ID = "center-source";
const CENTER_FILL_LAYER_ID = "center-fill-layer";
const CENTER_OUTLINE_LAYER_ID = "center-outline-layer";
const CENTER_RADIUS_METERS = 120;
const BUILDING_EXTRUSION_LAYER_ID = "building-3d-layer";
const TOMTOM_3D_BUILDING_LAYER_ID = "3D - Building";

type BuildingLayerCandidate = {
  source: string;
  sourceLayer: string;
  beforeLayerId?: string;
};

function markerColor(waitMax: number): string {
  if (waitMax <= 15) {
    return "#78C972";
  }
  if (waitMax <= 30) {
    return "#F5B700";
  }
  return "#FF7A2F";
}

function getTomTomStyleUrl(): string {
  return import.meta.env.VITE_TOMTOM_STYLE_URL?.trim() ?? "";
}

function circlePolygon(center: Coordinates, radiusMeters: number, points = 64): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: Array<[number, number]> = [];
  const earthRadius = 6_378_137;
  const latRad = (center.lat * Math.PI) / 180;
  const lngRad = (center.lng * Math.PI) / 180;
  const angularDistance = radiusMeters / earthRadius;

  for (let i = 0; i <= points; i += 1) {
    const bearing = (2 * Math.PI * i) / points;
    const lat2 = Math.asin(
      Math.sin(latRad) * Math.cos(angularDistance) +
        Math.cos(latRad) * Math.sin(angularDistance) * Math.cos(bearing)
    );
    const lng2 =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latRad),
        Math.cos(angularDistance) - Math.sin(latRad) * Math.sin(lat2)
      );
    coords.push([(lng2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }

  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [coords]
    },
    properties: {}
  };
}

function updateCenterCircle(map: MapLibreMap, center: Coordinates): void {
  const data = circlePolygon(center, CENTER_RADIUS_METERS);
  const source = map.getSource(CENTER_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
  if (source) {
    source.setData(data);
    return;
  }

  map.addSource(CENTER_SOURCE_ID, {
    type: "geojson",
    data
  });

  map.addLayer({
    id: CENTER_FILL_LAYER_ID,
    type: "fill",
    source: CENTER_SOURCE_ID,
    paint: {
      "fill-color": "#3B82F6",
      "fill-opacity": 0.28
    }
  });

  map.addLayer({
    id: CENTER_OUTLINE_LAYER_ID,
    type: "line",
    source: CENTER_SOURCE_ID,
    paint: {
      "line-color": "#3B82F6",
      "line-width": 2
    }
  });
}

function findBuildingLayerCandidate(map: MapLibreMap): BuildingLayerCandidate | null {
  const layers = map.getStyle().layers ?? [];
  for (const layer of layers) {
    const source = "source" in layer && typeof layer.source === "string" ? layer.source : "";
    const sourceLayer =
      "source-layer" in layer && typeof layer["source-layer"] === "string" ? layer["source-layer"] : "";
    if (!source || !sourceLayer) {
      continue;
    }

    if (sourceLayer.toLowerCase().includes("building") || layer.id.toLowerCase().includes("building")) {
      return {
        source,
        sourceLayer,
        beforeLayerId: layer.id
      };
    }
  }

  return null;
}

function addBuildingExtrusionLayer(map: MapLibreMap): void {
  if (map.getLayer(BUILDING_EXTRUSION_LAYER_ID)) {
    return;
  }

  const candidate = findBuildingLayerCandidate(map);
  if (!candidate) {
    return;
  }

  // Try common building-height properties from vector styles (TomTom/OpenMapTiles variants).
  map.addLayer(
    {
      id: BUILDING_EXTRUSION_LAYER_ID,
      type: "fill-extrusion",
      source: candidate.source,
      "source-layer": candidate.sourceLayer,
      minzoom: 15,
      paint: {
        "fill-extrusion-color": "#DCE2EB",
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], ["get", "height"], 0],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], ["get", "min_height"], 0],
        "fill-extrusion-opacity": 0.8
      }
    },
    candidate.beforeLayerId
  );
}

function normalizeTomTomBuildingLayer(map: MapLibreMap): void {
  const layer = map.getLayer(TOMTOM_3D_BUILDING_LAYER_ID);
  if (!layer) {
    return;
  }

  map.setLayoutProperty(TOMTOM_3D_BUILDING_LAYER_ID, "visibility", "visible");
  const currentFilter = map.getFilter(TOMTOM_3D_BUILDING_LAYER_ID);
  if (Array.isArray(currentFilter) && currentFilter[0] === "all") {
    const normalizedFilter = currentFilter.filter((item) => item !== false);
    if (normalizedFilter.length !== currentFilter.length) {
      map.setFilter(TOMTOM_3D_BUILDING_LAYER_ID, normalizedFilter as maplibregl.FilterSpecification);
    }
  }
}

function applyMapMode(map: MapLibreMap, is3D: boolean): void {
  map.easeTo({
    pitch: is3D ? 55 : 0,
    duration: 350
  });

  const tomTom3DLayer = map.getLayer(TOMTOM_3D_BUILDING_LAYER_ID);
  if (tomTom3DLayer) {
    map.setLayoutProperty(TOMTOM_3D_BUILDING_LAYER_ID, "visibility", is3D ? "visible" : "none");
  }

  const custom3DLayer = map.getLayer(BUILDING_EXTRUSION_LAYER_ID);
  if (custom3DLayer) {
    map.setLayoutProperty(BUILDING_EXTRUSION_LAYER_ID, "visibility", is3D ? "visible" : "none");
  }
}

function markerNode(restaurant: RestaurantWithPrediction, selectedRestaurantId: string | null): HTMLDivElement {
  const isSelected = restaurant.id === selectedRestaurantId;
  const node = document.createElement("div");
  node.style.width = isSelected ? "26px" : "22px";
  node.style.height = isSelected ? "26px" : "22px";
  node.style.borderRadius = "9999px";
  node.style.background = markerColor(restaurant.prediction.waitTimeRange[1]);
  node.style.border = "3px solid #fff";
  node.style.boxShadow = "0 2px 6px rgba(15,23,42,0.25)";
  node.style.cursor = "pointer";
  return node;
}

function userLocationMarkerNode(): HTMLDivElement {
  const node = document.createElement("div");
  node.style.width = "38px";
  node.style.height = "50px";
  node.style.cursor = "grab";
  node.style.filter = "drop-shadow(0 5px 8px rgba(15,23,42,0.35))";
  node.style.zIndex = "2";
  node.innerHTML = `
    <svg viewBox="0 0 38 50" width="38" height="50" aria-hidden="true" focusable="false" style="display:block;pointer-events:none;">
      <path
        d="M19 48C15.6 42.8 5 29.2 5 18.9C5 10.9 11.3 4.5 19 4.5S33 10.9 33 18.9C33 29.2 22.4 42.8 19 48Z"
        fill="#2563EB"
        stroke="#FFFFFF"
        stroke-width="3"
        stroke-linejoin="round"
      />
      <circle cx="19" cy="19" r="7" fill="#FFFFFF" />
      <circle cx="19" cy="19" r="3.5" fill="#60A5FA" />
    </svg>
  `;

  return node;
}

export function MapView({ center, restaurants, selectedRestaurantId, onSelectRestaurant, onLocationChange }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const userMarkerRef = useRef<MapLibreMarker | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const [is3D, setIs3D] = useState(true);
  const styleUrl = getTomTomStyleUrl();
  const controlButtonClass =
    "flex h-10 w-10 items-center justify-center text-sm font-medium text-[#3b3d45] transition hover:bg-[#f1f2f3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2264d6]";

  useEffect(() => {
    if (!containerRef.current || !styleUrl || mapRef.current) {
      return;
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleUrl,
      center: [center.lng, center.lat],
      zoom: 14,
      pitch: is3D ? 55 : 0,
      bearing: is3D ? -15 : 0,
      maxPitch: 85,
      attributionControl: false
    });

    mapRef.current = map;
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");

    map.on("load", () => {
      updateCenterCircle(map, center);
      normalizeTomTomBuildingLayer(map);
      addBuildingExtrusionLayer(map);
      applyMapMode(map, is3D);
    });

    const userMarkerElement = userLocationMarkerNode();
    const userMarker = new maplibregl.Marker({
      element: userMarkerElement,
      draggable: true,
      anchor: "bottom"
    })
      .setLngLat([center.lng, center.lat])
      .addTo(map);

    userMarker.on("dragstart", () => {
      userMarkerElement.style.cursor = "grabbing";
    });

    userMarker.on("dragend", () => {
      userMarkerElement.style.cursor = "grab";
      const nextCenter = userMarker.getLngLat();
      onLocationChange({ lat: nextCenter.lat, lng: nextCenter.lng });
    });

    userMarkerRef.current = userMarker;

    return () => {
      userMarker.remove();
      userMarkerRef.current = null;
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [styleUrl]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    map.easeTo({ center: [center.lng, center.lat], duration: 400 });
    userMarkerRef.current?.setLngLat([center.lng, center.lat]);
    if (map.isStyleLoaded()) {
      updateCenterCircle(map, center);
    } else {
      map.once("load", () => updateCenterCircle(map, center));
    }
  }, [center]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    if (map.isStyleLoaded()) {
      applyMapMode(map, is3D);
      return;
    }

    map.once("load", () => applyMapMode(map, is3D));
  }, [is3D]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    for (const restaurant of restaurants) {
      const el = markerNode(restaurant, selectedRestaurantId);
      el.addEventListener("click", () => onSelectRestaurant(restaurant.id));

      const popupHtml = `
        <div style="font-size:12px;line-height:1.4;">
          <div style="font-weight:700;">${restaurant.name}</div>
          <div>${restaurant.category} - ${restaurant.isOpen ? "Open" : "Closed"}</div>
          <div>Wait: ${restaurant.prediction.waitTimeRange[0]}-${restaurant.prediction.waitTimeRange[1]} min</div>
        </div>
      `;

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([restaurant.position.lng, restaurant.position.lat])
        .setPopup(new maplibregl.Popup({ offset: 15 }).setHTML(popupHtml))
        .addTo(map);

      markersRef.current.push(marker);
    }
  }, [onSelectRestaurant, restaurants, selectedRestaurantId]);

  if (!styleUrl) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm text-slate-600">
        Missing VITE_TOMTOM_STYLE_URL
      </div>
    );
  }

    return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full [&_.maplibregl-ctrl-group]:hidden [&_.maplibregl-ctrl-top-right]:hidden [&_.maplibregl-ctrl-bottom-right]:hidden"
      />
      <div className="absolute right-3 bottom-24 lg:bottom-6 flex flex-col overflow-hidden rounded-[5px] border border-[rgba(178,182,189,0.4)] bg-white shadow-[0_1px_1px_rgba(97,104,117,0.05),0_2px_2px_rgba(97,104,117,0.05)]">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
          className={controlButtonClass}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
          className={`${controlButtonClass} border-t border-[rgba(178,182,189,0.4)]`}
        >
          -
        </button>
        <button
          type="button"
          aria-label={is3D ? "Switch to 2D" : "Switch to 3D"}
          onClick={() => setIs3D((prev) => !prev)}
          className={`${controlButtonClass} border-t border-[rgba(178,182,189,0.4)]`}
        >
          {is3D ? "2D" : "3D"}
        </button>
      </div>
    </div>
  );
}
