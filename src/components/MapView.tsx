import { useEffect, useRef, useState } from "react";
import maplibregl, { type Map as MapLibreMap, type Marker as MapLibreMarker } from "maplibre-gl";
import type { BusynessLevel, Coordinates, RestaurantWithPrediction } from "../types";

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
const SELECTED_MARKER_BORDER_COLOR = "#2563EB";
const COMPARISON_FILTER_OPERATORS = new Set(["<", "<=", ">", ">="]);

type BuildingLayerCandidate = {
  source: string;
  sourceLayer: string;
  beforeLayerId?: string;
};

type StyleExpression = [string, ...unknown[]];

function busynessTone(level: BusynessLevel): string {
  if (level === "high") {
    return "#731e25";
  }
  if (level === "medium") {
    return "#bb5a00";
  }
  return "#1f8f4d";
}

function formatBusynessLevel(level: BusynessLevel): string {
  return level.toUpperCase();
}

function ordersAheadValue(restaurant: RestaurantWithPrediction): number {
  const [minOrders, maxOrders] = restaurant.prediction.ordersAheadRange;
  return Math.round((minOrders + maxOrders) / 2);
}

function formatOrdersAheadRange(restaurant: RestaurantWithPrediction): string {
  const [minOrders, maxOrders] = restaurant.prediction.ordersAheadRange;
  return `${minOrders}-${maxOrders} orders ahead`;
}

function ordersBarHeight(ordersAhead: number): number {
  const minHeight = 18;
  const maxHeight = 58;
  const cappedOrders = Math.min(Math.max(ordersAhead, 0), 20);
  return minHeight + Math.round((cappedOrders / 20) * (maxHeight - minHeight));
}

function divWithStyles(styles: Partial<CSSStyleDeclaration>): HTMLDivElement {
  const node = document.createElement("div");
  Object.assign(node.style, styles);
  return node;
}

function getTomTomStyleUrl(): string {
  return import.meta.env.VITE_TOMTOM_STYLE_URL?.trim() ?? "";
}

function isExpression(value: unknown): value is StyleExpression {
  return Array.isArray(value) && typeof value[0] === "string";
}

function collectReadProperties(expression: unknown, properties = new Set<string>()): Set<string> {
  if (!isExpression(expression)) {
    return properties;
  }

  if (expression[0] === "get" && typeof expression[1] === "string") {
    properties.add(expression[1]);
    return properties;
  }

  expression.forEach((item) => collectReadProperties(item, properties));
  return properties;
}

function notNullFilter(property: string): unknown[] {
  return ["!=", ["typeof", ["get", property]], "null"];
}

function sanitizeNumericFilterExpression(expression: unknown): unknown {
  if (!isExpression(expression)) {
    return expression;
  }

  const [operator, ...args] = expression;
  const nextExpression = [operator, ...args.map((arg) => sanitizeNumericFilterExpression(arg))];
  if (!COMPARISON_FILTER_OPERATORS.has(operator)) {
    return nextExpression;
  }

  const readProperties = Array.from(collectReadProperties(expression));
  if (readProperties.length === 0) {
    return nextExpression;
  }

  return ["all", ...readProperties.map(notNullFilter), nextExpression];
}

function normalizeTomTom3DFilter(filter: unknown): maplibregl.FilterSpecification | undefined {
  if (!Array.isArray(filter) || filter[0] !== "all") {
    return sanitizeNumericFilterExpression(filter) as maplibregl.FilterSpecification | undefined;
  }

  const normalizedFilter = filter.filter((item) => item !== false);
  return sanitizeNumericFilterExpression(normalizedFilter) as maplibregl.FilterSpecification;
}

function sanitizeTomTomStyle(style: maplibregl.StyleSpecification): maplibregl.StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((layer) => {
      const currentFilter = "filter" in layer ? normalizeTomTom3DFilter(layer.filter) : undefined;
      if (layer.id !== TOMTOM_3D_BUILDING_LAYER_ID) {
        return currentFilter ? ({ ...layer, filter: currentFilter } as maplibregl.LayerSpecification) : layer;
      }

      const currentPaint = "paint" in layer && layer.paint ? layer.paint : {};

      // Some TomTom building tiles include height fields with null values; MapLibre needs numeric extrusion values.
      return {
        ...layer,
        filter: currentFilter,
        paint: {
          ...currentPaint,
          "fill-extrusion-base": ["number", ["get", "ground_height"], 0],
          "fill-extrusion-height": ["number", ["get", "height"], 4]
        }
      } as maplibregl.LayerSpecification;
    })
  };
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
        "fill-extrusion-height": ["number", ["get", "render_height"], ["get", "height"], 0],
        "fill-extrusion-base": ["number", ["get", "render_min_height"], ["get", "min_height"], 0],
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
  const ordersAhead = ordersAheadValue(restaurant);
  const ordersAheadLabel = formatOrdersAheadRange(restaurant);
  const tone = busynessTone(restaurant.prediction.busynessLevel);
  const barHeight = ordersBarHeight(ordersAhead);
  const node = document.createElement("div");
  node.style.position = "relative";
  node.style.width = "0";
  node.style.height = "0";
  node.style.cursor = "pointer";
  node.style.fontFamily = "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif";
  node.style.zIndex = isSelected ? "3" : "1";

  const connector = divWithStyles({
    position: "absolute",
    left: "0",
    top: "-29px",
    width: "1px",
    height: "21px",
    background: "rgba(59,61,69,0.32)",
    transform: "translateX(-50%)",
    pointerEvents: "none"
  });

  const anchor = divWithStyles({
    position: "absolute",
    left: "0",
    top: "0",
    width: "15px",
    height: "15px",
    borderRadius: "9999px",
    border: "3px solid #ffffff",
    background: tone,
    boxShadow: "0 1px 1px rgba(97,104,117,0.05), 0 2px 2px rgba(97,104,117,0.05)",
    transform: "translate(-50%, -50%)",
    pointerEvents: "auto"
  });

  const card = divWithStyles({
    position: "absolute",
    left: isSelected ? "-101px" : "-70px",
    bottom: "29px",
    width: isSelected ? "202px" : "140px",
    display: "grid",
    gridTemplateColumns: isSelected ? "1fr 34px" : "1fr 28px",
    gap: isSelected ? "10px" : "8px",
    alignItems: "end",
    minHeight: isSelected ? "94px" : "74px",
    padding: isSelected ? "12px 12px 11px 14px" : "9px 9px 8px 10px",
    border: isSelected ? `3px solid ${SELECTED_MARKER_BORDER_COLOR}` : "1px solid rgba(178,182,189,0.4)",
    borderRadius: "5px",
    background: "#ffffff",
    boxShadow: isSelected
      ? "0 1px 1px rgba(97,104,117,0.08), 0 3px 8px rgba(59,61,69,0.16)"
      : "0 1px 1px rgba(97,104,117,0.05), 0 2px 2px rgba(97,104,117,0.05)",
    outline: "none",
    pointerEvents: "auto"
  });

  const content = divWithStyles({ minWidth: "0" });
  const name = divWithStyles({
    maxWidth: isSelected ? "132px" : "98px",
    overflow: "hidden",
    color: "#000000",
    fontSize: isSelected ? "14px" : "12px",
    fontWeight: "700",
    lineHeight: "1.18",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap"
  });
  name.textContent = restaurant.name;

  const orders = divWithStyles({
    marginTop: isSelected ? "7px" : "5px",
    color: "#3b3d45",
    fontSize: isSelected ? "15px" : "11px",
    fontWeight: "800",
    lineHeight: "1.15",
    whiteSpace: "nowrap"
  });
  orders.textContent = ordersAheadLabel;

  const status = divWithStyles({
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    marginTop: isSelected ? "7px" : "5px",
    color: "#656a76",
    fontSize: "9px",
    fontWeight: "700",
    letterSpacing: "1.1px",
    lineHeight: "1",
    textTransform: "uppercase"
  });
  const statusSwatch = divWithStyles({
    width: "6px",
    height: "6px",
    borderRadius: "2px",
    background: tone
  });
  status.append(statusSwatch, formatBusynessLevel(restaurant.prediction.busynessLevel));

  const barTrack = divWithStyles({
    display: "flex",
    alignItems: "end",
    justifyContent: "center",
    width: isSelected ? "34px" : "28px",
    height: isSelected ? "72px" : "62px",
    borderRadius: "4px",
    background: "#f1f2f3",
    border: "1px solid rgba(178,182,189,0.28)",
    padding: "3px"
  });
  const bar = divWithStyles({
    width: isSelected ? "24px" : "18px",
    height: `${isSelected ? Math.min(barHeight + 8, 68) : barHeight}px`,
    borderRadius: "3px 3px 2px 2px",
    background: tone
  });

  content.append(name, orders, status);
  barTrack.append(bar);
  card.append(content, barTrack);
  node.append(connector, anchor, card);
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
  const [isLocating, setIsLocating] = useState(false);
  const styleUrl = getTomTomStyleUrl();
  const controlButtonClass =
    "flex h-10 w-10 items-center justify-center text-sm font-medium text-[#3b3d45] transition hover:bg-[#f1f2f3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2264d6]";

  useEffect(() => {
    if (!containerRef.current || !styleUrl || mapRef.current) {
      return;
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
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

    map.setStyle(styleUrl, {
      transformStyle: (_previousStyle, nextStyle) => sanitizeTomTomStyle(nextStyle)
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
          <div>${restaurant.category}</div>
          <div>Wait: ${restaurant.prediction.waitTimeRange[0]}-${restaurant.prediction.waitTimeRange[1]} min</div>
        </div>
      `;

      const marker = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([restaurant.position.lng, restaurant.position.lat])
        .setPopup(new maplibregl.Popup({ offset: 15 }).setHTML(popupHtml))
        .addTo(map);

      markersRef.current.push(marker);
    }
  }, [onSelectRestaurant, restaurants, selectedRestaurantId]);

  const recenterToCurrentLocation = () => {
    if (isLocating || !("geolocation" in navigator)) {
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const gpsCenter = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        const map = mapRef.current;
        if (map) {
          map.easeTo({ center: [gpsCenter.lng, gpsCenter.lat], duration: 400 });
          userMarkerRef.current?.setLngLat([gpsCenter.lng, gpsCenter.lat]);
          if (map.isStyleLoaded()) {
            updateCenterCircle(map, gpsCenter);
          } else {
            map.once("load", () => updateCenterCircle(map, gpsCenter));
          }
        }

        onLocationChange(gpsCenter);
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 5000
      }
    );
  };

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
          aria-label="Recenter to current location"
          onClick={recenterToCurrentLocation}
          disabled={isLocating}
          className={`${controlButtonClass} border-b border-[rgba(178,182,189,0.4)] disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {isLocating ? (
            "..."
          ) : (
            <svg viewBox="0 0 24 24" className="h-7 w-7 rotate-45 transform" aria-hidden="true">
              <path
                d="M12 3.5 19 19l-7-3.2L5 19 12 3.5Z"
                fill="#2F80FF"
                stroke="#FFFFFF"
                strokeLinejoin="round"
                strokeWidth="1.6"
              />
            </svg>
          )}
        </button>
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
