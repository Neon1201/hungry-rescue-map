import { useEffect, useRef } from "react";
import maplibregl, { type Map as MapLibreMap, type Marker as MapLibreMarker } from "maplibre-gl";
import type { Coordinates, RestaurantWithPrediction } from "../types";

type MapViewProps = {
  center: Coordinates;
  restaurants: RestaurantWithPrediction[];
  selectedRestaurantId: string | null;
  onSelectRestaurant: (restaurantId: string) => void;
};

const CENTER_SOURCE_ID = "center-source";
const CENTER_FILL_LAYER_ID = "center-fill-layer";
const CENTER_OUTLINE_LAYER_ID = "center-outline-layer";
const CENTER_RADIUS_METERS = 120;

function markerColor(waitMax: number): string {
  if (waitMax <= 15) {
    return "#78C972";
  }
  if (waitMax <= 30) {
    return "#F5B700";
  }
  return "#FF7A2F";
}

function getTomTomApiKey(): string {
  return import.meta.env.VITE_TOMTOM_API_KEY?.trim() ?? "";
}

function getTomTomStyleUrl(): string {
  return import.meta.env.VITE_TOMTOM_STYLE_URL?.trim() ?? "";
}

function fallbackRasterStyle(apiKey: string): maplibregl.StyleSpecification {
  return {
    version: 8,
    name: "TomTom Raster Fallback",
    sources: {
      tomtomBase: {
        type: "raster",
        tiles: [`https://api.tomtom.com/map/1/tile/basic/main/{z}/{x}/{y}.png?key=${encodeURIComponent(apiKey)}`],
        tileSize: 256,
        attribution:
          '&copy; <a href="https://www.tomtom.com/">TomTom</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      },
      tomtomTraffic: {
        type: "raster",
        tiles: [`https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(apiKey)}`],
        tileSize: 256,
        attribution: 'Traffic data &copy; <a href="https://www.tomtom.com/">TomTom</a>'
      }
    },
    layers: [
      { id: "tomtom-base", type: "raster", source: "tomtomBase" },
      { id: "tomtom-traffic", type: "raster", source: "tomtomTraffic", paint: { "raster-opacity": 0.9 } }
    ]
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

export function MapView({ center, restaurants, selectedRestaurantId, onSelectRestaurant }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const apiKey = getTomTomApiKey();
  const styleUrl = getTomTomStyleUrl();

  useEffect(() => {
    if (!containerRef.current || !apiKey || mapRef.current) {
      return;
    }

    const style = styleUrl || fallbackRasterStyle(apiKey);
    const map = new maplibregl.Map({
      container: containerRef.current,
      style,
      center: [center.lng, center.lat],
      zoom: 14,
      attributionControl: false
    });

    mapRef.current = map;
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

    map.on("load", () => {
      updateCenterCircle(map, center);
    });

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [apiKey, center, styleUrl]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    map.easeTo({ center: [center.lng, center.lat], duration: 400 });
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

  if (!apiKey) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm text-slate-600">
        Missing VITE_TOMTOM_API_KEY
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
}
