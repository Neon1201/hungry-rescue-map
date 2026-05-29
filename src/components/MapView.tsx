import { useEffect, useRef, useState } from "react";
import maplibregl, { type Map as MapLibreMap, type Marker as MapLibreMarker } from "maplibre-gl";
import type { Coordinates, Daypart, RestaurantWithPrediction, RouteSummary } from "../types";

type MapViewProps = {
  center: Coordinates;
  restaurants: RestaurantWithPrediction[];
  selectedRestaurantId: string | null;
  routeSummary: RouteSummary | null;
  daypart: Daypart;
  showLabels: boolean;
  onSelectRestaurant: (restaurantId: string | null) => void;
  onLocationChange: (center: Coordinates) => void;
  onSelectedMarkerAnchorChange: (anchor: { x: number; y: number } | null) => void;
};

const CENTER_SOURCE_ID = "center-source";
const CENTER_FILL_LAYER_ID = "center-fill-layer";
const CENTER_OUTLINE_LAYER_ID = "center-outline-layer";
const CENTER_RADIUS_METERS = 120;
const ROUTE_SOURCE_ID = "route-source";
const ROUTE_LAYER_ID = "route-layer";
const ROUTE_CONNECTOR_SOURCE_ID = "route-connector-source";
const ROUTE_CONNECTOR_LAYER_ID = "route-connector-layer";
const ROUTE_CONNECTOR_COLOR = "#94A3B8";
const RESTAURANT_TOWER_SOURCE_ID = "restaurant-tower-source";
const RESTAURANT_SELECTED_TOWER_STROKE_SOURCE_ID = "restaurant-selected-tower-stroke-source";
const RESTAURANT_SELECTED_TOWER_STROKE_LAYER_ID = "restaurant-selected-tower-stroke-layer";
const RESTAURANT_TOWER_LAYER_ID = "restaurant-tower-layer";
const RESTAURANT_SELECTED_TOWER_LAYER_ID = "restaurant-selected-tower-layer";
const RESTAURANT_TOWER_SHINE_LAYER_ID = "restaurant-tower-shine-layer";
const RESTAURANT_SELECTED_TOWER_SHINE_LAYER_ID = "restaurant-selected-tower-shine-layer";
const RESTAURANT_HALO_SOURCE_ID = "restaurant-halo-source";
const RESTAURANT_HALO_LAYER_ID = "restaurant-halo-layer";
const RESTAURANT_SELECTED_DOT_SHADOW_LAYER_ID = "restaurant-selected-dot-shadow-layer";
const RESTAURANT_DOT_LAYER_ID = "restaurant-dot-layer";
const BUILDING_EXTRUSION_LAYER_ID = "building-3d-layer";
const TOMTOM_3D_BUILDING_LAYER_ID = "3D - Building";
const FALLBACK_MAP_STYLE_URL = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
const SELECTED_CARD_LEFT_OVERHANG_PX = 114;
const SELECTED_CARD_TOP_OVERHANG_PX = 136;
const COMPARISON_FILTER_OPERATORS = new Set(["<", "<=", ">", ">="]);
const RESTAURANT_TOWER_RADIUS_METERS = 7;
const SELECTED_RESTAURANT_TOWER_RADIUS_METERS = RESTAURANT_TOWER_RADIUS_METERS * 1.15;
const SELECTED_RESTAURANT_TOWER_STROKE_RADIUS_METERS = SELECTED_RESTAURANT_TOWER_RADIUS_METERS + 2;
const SELECTED_TOWER_GREEN = "#22C55E";
const SELECTED_TOWER_GREEN_DARK = "#16A34A";

type BuildingLayerCandidate = {
  source: string;
  sourceLayer: string;
  beforeLayerId?: string;
};

type StyleExpression = [string, ...unknown[]];

function routeTone(status?: RouteSummary["trafficStatus"]): string {
  switch (status) {
    case "closed":
      return "#991B1B";
    case "heavy":
      return "#DC2626";
    case "moderate":
      return "#F59E0B";
    case "light":
      return "#22C55E";
    default:
      return "#2563EB";
  }
}

function restaurantTone(restaurant: RestaurantWithPrediction): string {
  switch (restaurant.prediction.busynessLevel) {
    case "high":
      return "#F54800";
    case "medium":
      return "#FFD436";
    case "low":
    default:
      return "#1F6EF2";
  }
}

function ordersAheadValue(restaurant: RestaurantWithPrediction): number {
  const [minOrders, maxOrders] = restaurant.prediction.ordersAheadRange;
  return Math.round((minOrders + maxOrders) / 2);
}

function towerHeightMeters(ordersAhead: number): number {
  const minHeight = 70;
  const maxHeight = 560;
  const cappedOrders = Math.min(Math.max(ordersAhead, 0), 32);
  return minHeight + Math.round((cappedOrders / 32) * (maxHeight - minHeight));
}

function getTomTomStyleUrl(): string {
  return import.meta.env.VITE_TOMTOM_STYLE_URL?.trim() || FALLBACK_MAP_STYLE_URL;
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
      const sourceLayer =
        "source-layer" in layer && typeof layer["source-layer"] === "string" ? layer["source-layer"] : "";
      if (isGlobalTrafficLayer(layer.id, sourceLayer)) {
        return {
          ...layer,
          layout: {
            ...("layout" in layer && layer.layout ? layer.layout : {}),
            visibility: "none"
          }
        } as maplibregl.LayerSpecification;
      }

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

function isGlobalTrafficLayer(layerId: string, sourceLayer: string): boolean {
  const name = `${layerId} ${sourceLayer}`.toLowerCase();
  return (
    name.includes("traffic") ||
    name.includes("flow") ||
    name.includes("incident") ||
    name.includes("congestion") ||
    name.includes("roadshield-traffic")
  );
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

function offsetCoordinate(center: Coordinates, eastMeters: number, northMeters: number): Coordinates {
  return {
    lat: center.lat + northMeters / 111_320,
    lng: center.lng + eastMeters / (111_320 * Math.cos((center.lat * Math.PI) / 180))
  };
}

function cylinderFootprintPolygon(center: Coordinates, radiusMeters: number, points = 28): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  for (let index = 0; index <= points; index += 1) {
    const angle = (2 * Math.PI * index) / points;
    const coordinate = offsetCoordinate(center, Math.cos(angle) * radiusMeters, Math.sin(angle) * radiusMeters);
    coords.push([coordinate.lng, coordinate.lat]);
  }
  return coords;
}

function towerFeatureCollection(restaurants: RestaurantWithPrediction[], selectedRestaurantId: string | null): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  return {
    type: "FeatureCollection",
    features: restaurants.map((restaurant) => {
      const orders = ordersAheadValue(restaurant);
      const isSelected = restaurant.id === selectedRestaurantId;
      const hasSelection = selectedRestaurantId !== null;
      const tone = restaurantTone(restaurant);
      return {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            cylinderFootprintPolygon(
              restaurant.position,
              isSelected ? SELECTED_RESTAURANT_TOWER_RADIUS_METERS : RESTAURANT_TOWER_RADIUS_METERS,
              32
            )
          ]
        },
        properties: {
          restaurantId: restaurant.id,
          category: restaurant.category,
          categoryColor: tone,
          ordersMidpoint: orders,
          heightMeters: towerHeightMeters(orders),
          strokeHeightMeters: towerHeightMeters(orders) + 2,
          isSelected,
          isDimmed: hasSelection && !isSelected,
          towerColor: tone
        }
      };
    })
  };
}

function selectedTowerStrokeFeatureCollection(restaurants: RestaurantWithPrediction[], selectedRestaurantId: string | null): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const selectedRestaurant = selectedRestaurantId
    ? restaurants.find((restaurant) => restaurant.id === selectedRestaurantId)
    : undefined;

  if (!selectedRestaurant) {
    return {
      type: "FeatureCollection",
      features: []
    };
  }

  const orders = ordersAheadValue(selectedRestaurant);
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            cylinderFootprintPolygon(selectedRestaurant.position, SELECTED_RESTAURANT_TOWER_STROKE_RADIUS_METERS, 32)
          ]
        },
        properties: {
          restaurantId: selectedRestaurant.id,
          heightMeters: towerHeightMeters(orders) + 2
        }
      }
    ]
  };
}

function pointFeatureCollection(restaurants: RestaurantWithPrediction[], selectedRestaurantId: string | null): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: restaurants.map((restaurant) => {
      const isSelected = restaurant.id === selectedRestaurantId;
      const hasSelection = selectedRestaurantId !== null;
      return {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [restaurant.position.lng, restaurant.position.lat]
        },
        properties: {
          restaurantId: restaurant.id,
          categoryColor: restaurantTone(restaurant),
          isSelected,
          opacity: isSelected ? 0.95 : hasSelection ? 0.35 : 0.78
        }
      };
    })
  };
}

function updateRestaurantLayers(map: MapLibreMap, restaurants: RestaurantWithPrediction[], selectedRestaurantId: string | null, is3D: boolean): void {
  const towerData = towerFeatureCollection(restaurants, selectedRestaurantId);
  const selectedTowerStrokeData = selectedTowerStrokeFeatureCollection(restaurants, selectedRestaurantId);
  const pointData = pointFeatureCollection(restaurants, selectedRestaurantId);
  const towerSource = map.getSource(RESTAURANT_TOWER_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
  const selectedTowerStrokeSource = map.getSource(RESTAURANT_SELECTED_TOWER_STROKE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
  const haloSource = map.getSource(RESTAURANT_HALO_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;

  if (towerSource) {
    towerSource.setData(towerData);
  } else {
    map.addSource(RESTAURANT_TOWER_SOURCE_ID, { type: "geojson", data: towerData });
  }

  if (selectedTowerStrokeSource) {
    selectedTowerStrokeSource.setData(selectedTowerStrokeData);
  } else {
    map.addSource(RESTAURANT_SELECTED_TOWER_STROKE_SOURCE_ID, { type: "geojson", data: selectedTowerStrokeData });
  }

  if (haloSource) {
    haloSource.setData(pointData);
  } else {
    map.addSource(RESTAURANT_HALO_SOURCE_ID, { type: "geojson", data: pointData });
  }

  if (!map.getLayer(RESTAURANT_HALO_LAYER_ID)) {
    map.addLayer({
      id: RESTAURANT_HALO_LAYER_ID,
      type: "circle",
      source: RESTAURANT_HALO_SOURCE_ID,
      filter: ["==", ["get", "isSelected"], true],
      paint: {
        "circle-color": ["get", "categoryColor"],
        "circle-radius": 28,
        "circle-opacity": 0.24,
        "circle-blur": 0.55,
        "circle-stroke-color": ["get", "categoryColor"],
        "circle-stroke-width": 2,
        "circle-stroke-opacity": 0.7
      }
    });
  }

  if (!map.getLayer(RESTAURANT_SELECTED_TOWER_STROKE_LAYER_ID)) {
    map.addLayer({
      id: RESTAURANT_SELECTED_TOWER_STROKE_LAYER_ID,
      type: "fill-extrusion",
      source: RESTAURANT_SELECTED_TOWER_STROKE_SOURCE_ID,
      paint: {
        "fill-extrusion-color": SELECTED_TOWER_GREEN_DARK,
        "fill-extrusion-height": ["get", "heightMeters"],
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.9,
        "fill-extrusion-vertical-gradient": true
      }
    });
  }

  if (!map.getLayer(RESTAURANT_TOWER_LAYER_ID)) {
    map.addLayer({
      id: RESTAURANT_TOWER_LAYER_ID,
      type: "fill-extrusion",
      source: RESTAURANT_TOWER_SOURCE_ID,
      paint: {
        "fill-extrusion-color": ["get", "categoryColor"],
        "fill-extrusion-height": ["get", "heightMeters"],
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": selectedRestaurantId ? 0.48 : 0.95,
        "fill-extrusion-vertical-gradient": true
      }
    });
  }

  if (!map.getLayer(RESTAURANT_SELECTED_TOWER_LAYER_ID)) {
    map.addLayer({
      id: RESTAURANT_SELECTED_TOWER_LAYER_ID,
      type: "fill-extrusion",
      source: RESTAURANT_TOWER_SOURCE_ID,
      filter: ["==", ["get", "restaurantId"], selectedRestaurantId ?? "__none__"],
      paint: {
        "fill-extrusion-color": SELECTED_TOWER_GREEN,
        "fill-extrusion-height": ["get", "heightMeters"],
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 1,
        "fill-extrusion-vertical-gradient": true
      }
    });
  }

  if (!map.getLayer(RESTAURANT_TOWER_SHINE_LAYER_ID)) {
    map.addLayer({
      id: RESTAURANT_TOWER_SHINE_LAYER_ID,
      type: "fill-extrusion",
      source: RESTAURANT_TOWER_SOURCE_ID,
      paint: {
        "fill-extrusion-color": "#FFFFFF",
        "fill-extrusion-height": ["get", "heightMeters"],
        "fill-extrusion-base": ["*", ["get", "heightMeters"], 0.08],
        "fill-extrusion-opacity": selectedRestaurantId ? 0.12 : 0.18,
        "fill-extrusion-vertical-gradient": true
      }
    });
  }

  if (!map.getLayer(RESTAURANT_SELECTED_TOWER_SHINE_LAYER_ID)) {
    map.addLayer({
      id: RESTAURANT_SELECTED_TOWER_SHINE_LAYER_ID,
      type: "fill-extrusion",
      source: RESTAURANT_TOWER_SOURCE_ID,
      filter: ["==", ["get", "restaurantId"], selectedRestaurantId ?? "__none__"],
      paint: {
        "fill-extrusion-color": "#FFFFFF",
        "fill-extrusion-height": ["get", "heightMeters"],
        "fill-extrusion-base": ["*", ["get", "heightMeters"], 0.06],
        "fill-extrusion-opacity": 0.22,
        "fill-extrusion-vertical-gradient": true
      }
    });
  }

  if (!map.getLayer(RESTAURANT_SELECTED_DOT_SHADOW_LAYER_ID)) {
    map.addLayer({
      id: RESTAURANT_SELECTED_DOT_SHADOW_LAYER_ID,
      type: "circle",
      source: RESTAURANT_HALO_SOURCE_ID,
      filter: ["==", ["get", "isSelected"], true],
      paint: {
        "circle-color": "#0F172A",
        "circle-radius": 14,
        "circle-opacity": 0.26,
        "circle-blur": 0.55
      }
    });
  }

  if (!map.getLayer(RESTAURANT_DOT_LAYER_ID)) {
    map.addLayer({
      id: RESTAURANT_DOT_LAYER_ID,
      type: "circle",
      source: RESTAURANT_HALO_SOURCE_ID,
      paint: {
        "circle-color": ["get", "categoryColor"],
        "circle-radius": ["case", ["get", "isSelected"], 8, 6],
        "circle-opacity": ["get", "opacity"],
        "circle-stroke-color": "#FFFFFF",
        "circle-stroke-width": ["case", ["get", "isSelected"], 3, 0],
        "circle-stroke-opacity": ["case", ["get", "isSelected"], 1, 0]
      }
    });
  }

  map.setFilter(RESTAURANT_TOWER_LAYER_ID, selectedRestaurantId ? ["!=", ["get", "restaurantId"], selectedRestaurantId] : undefined);
  map.setFilter(RESTAURANT_SELECTED_TOWER_LAYER_ID, ["==", ["get", "restaurantId"], selectedRestaurantId ?? "__none__"]);
  map.setFilter(RESTAURANT_TOWER_SHINE_LAYER_ID, selectedRestaurantId ? ["!=", ["get", "restaurantId"], selectedRestaurantId] : undefined);
  map.setFilter(RESTAURANT_SELECTED_TOWER_SHINE_LAYER_ID, ["==", ["get", "restaurantId"], selectedRestaurantId ?? "__none__"]);
  map.setFilter(RESTAURANT_SELECTED_DOT_SHADOW_LAYER_ID, ["==", ["get", "restaurantId"], selectedRestaurantId ?? "__none__"]);
  map.setPaintProperty(RESTAURANT_TOWER_LAYER_ID, "fill-extrusion-opacity", selectedRestaurantId ? 0.48 : 0.95);
  map.setPaintProperty(RESTAURANT_TOWER_SHINE_LAYER_ID, "fill-extrusion-opacity", selectedRestaurantId ? 0.12 : 0.18);
  map.setLayoutProperty(RESTAURANT_SELECTED_TOWER_STROKE_LAYER_ID, "visibility", is3D ? "visible" : "none");
  map.setLayoutProperty(RESTAURANT_TOWER_LAYER_ID, "visibility", is3D ? "visible" : "none");
  map.setLayoutProperty(RESTAURANT_SELECTED_TOWER_LAYER_ID, "visibility", is3D ? "visible" : "none");
  map.setLayoutProperty(RESTAURANT_TOWER_SHINE_LAYER_ID, "visibility", is3D ? "visible" : "none");
  map.setLayoutProperty(RESTAURANT_SELECTED_TOWER_SHINE_LAYER_ID, "visibility", is3D ? "visible" : "none");
  map.setLayoutProperty(RESTAURANT_HALO_LAYER_ID, "visibility", "none");
  map.setLayoutProperty(RESTAURANT_SELECTED_DOT_SHADOW_LAYER_ID, "visibility", is3D ? "none" : "visible");
  map.setLayoutProperty(RESTAURANT_DOT_LAYER_ID, "visibility", is3D ? "none" : "visible");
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

function routeConnectorFeatureCollection(
  origin: Coordinates,
  destination: Coordinates,
  routeCoordinates: Coordinates[]
): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  const firstRoutePoint = routeCoordinates[0];
  const lastRoutePoint = routeCoordinates[routeCoordinates.length - 1];
  const features: Array<GeoJSON.Feature<GeoJSON.LineString>> = [];

  if (firstRoutePoint) {
    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [origin.lng, origin.lat],
          [firstRoutePoint.lng, firstRoutePoint.lat]
        ]
      },
      properties: { connector: "origin" }
    });
  }

  if (lastRoutePoint) {
    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [lastRoutePoint.lng, lastRoutePoint.lat],
          [destination.lng, destination.lat]
        ]
      },
      properties: { connector: "destination" }
    });
  }

  return {
    type: "FeatureCollection",
    features
  };
}

function updateRouteLine(map: MapLibreMap, routeSummary: RouteSummary, origin: Coordinates, destination: Coordinates): void {
  const routeData: GeoJSON.Feature<GeoJSON.LineString> = {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: routeSummary.coordinates.map((point) => [point.lng, point.lat])
    },
    properties: {}
  };
  const connectorData = routeConnectorFeatureCollection(origin, destination, routeSummary.coordinates);

  const source = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
  const connectorSource = map.getSource(ROUTE_CONNECTOR_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
  if (source) {
    source.setData(routeData);
    if (connectorSource) {
      connectorSource.setData(connectorData);
    }
    if (map.getLayer(ROUTE_LAYER_ID)) {
      map.setPaintProperty(ROUTE_LAYER_ID, "line-color", routeTone(routeSummary.trafficStatus));
      if (map.getLayer(ROUTE_CONNECTOR_LAYER_ID)) {
        map.setPaintProperty(ROUTE_CONNECTOR_LAYER_ID, "line-color", ROUTE_CONNECTOR_COLOR);
        map.moveLayer(ROUTE_CONNECTOR_LAYER_ID, ROUTE_LAYER_ID);
      }
      if (map.getLayer(RESTAURANT_TOWER_LAYER_ID)) {
        map.moveLayer(ROUTE_LAYER_ID, RESTAURANT_TOWER_LAYER_ID);
      }
    }
    return;
  }

  map.addSource(ROUTE_SOURCE_ID, {
    type: "geojson",
    data: routeData
  });
  map.addSource(ROUTE_CONNECTOR_SOURCE_ID, {
    type: "geojson",
    data: connectorData
  });

  map.addLayer(
    {
      id: ROUTE_CONNECTOR_LAYER_ID,
      type: "line",
      source: ROUTE_CONNECTOR_SOURCE_ID,
      paint: {
        "line-color": ROUTE_CONNECTOR_COLOR,
        "line-width": 3,
        "line-opacity": 0.78,
        "line-dasharray": [1.2, 1.2]
      },
      layout: {
        "line-cap": "round",
        "line-join": "round"
      }
    },
    map.getLayer(ROUTE_LAYER_ID) ? ROUTE_LAYER_ID : map.getLayer(RESTAURANT_TOWER_LAYER_ID) ? RESTAURANT_TOWER_LAYER_ID : undefined
  );

  map.addLayer(
    {
      id: ROUTE_LAYER_ID,
      type: "line",
      source: ROUTE_SOURCE_ID,
      paint: {
        "line-color": routeTone(routeSummary.trafficStatus),
        "line-width": 6,
        "line-opacity": 0.9
      },
      layout: {
        "line-cap": "round",
        "line-join": "round"
      }
    },
    map.getLayer(RESTAURANT_TOWER_LAYER_ID) ? RESTAURANT_TOWER_LAYER_ID : undefined
  );
}

function clearRouteLine(map: MapLibreMap): void {
  if (map.getLayer(ROUTE_CONNECTOR_LAYER_ID)) {
    map.removeLayer(ROUTE_CONNECTOR_LAYER_ID);
  }
  if (map.getLayer(ROUTE_LAYER_ID)) {
    map.removeLayer(ROUTE_LAYER_ID);
  }
  if (map.getSource(ROUTE_CONNECTOR_SOURCE_ID)) {
    map.removeSource(ROUTE_CONNECTOR_SOURCE_ID);
  }
  if (map.getSource(ROUTE_SOURCE_ID)) {
    map.removeSource(ROUTE_SOURCE_ID);
  }
}

function distanceMeters(from: Coordinates, to: Coordinates): number {
  const earthRadius = 6_371_000;
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const dLat = lat2 - lat1;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function routeDistanceMeters(coordinates: Coordinates[]): number {
  let total = 0;
  for (let i = 1; i < coordinates.length; i += 1) {
    total += distanceMeters(coordinates[i - 1], coordinates[i]);
  }
  return total;
}

function routeMaxZoom(totalDistanceMeters: number): number {
  if (totalDistanceMeters < 900) {
    return 16.2;
  }
  if (totalDistanceMeters < 3_000) {
    return 15.3;
  }
  if (totalDistanceMeters < 9_000) {
    return 14.4;
  }
  return 13.2;
}

function hasOverlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function getTopOcclusion(mapRect: DOMRect, elementId: string): number {
  const overlay = document.getElementById(elementId);
  if (!overlay) {
    return 0;
  }
  const rect = overlay.getBoundingClientRect();
  if (!hasOverlap(mapRect, rect)) {
    return 0;
  }
  return Math.max(0, Math.min(rect.bottom, mapRect.bottom) - mapRect.top);
}

function getLeftOcclusion(mapRect: DOMRect, elementId: string): number {
  const overlay = document.getElementById(elementId);
  if (!overlay) {
    return 0;
  }
  const rect = overlay.getBoundingClientRect();
  if (!hasOverlap(mapRect, rect)) {
    return 0;
  }
  return Math.max(0, Math.min(rect.right, mapRect.right) - mapRect.left);
}

function getRightOcclusion(mapRect: DOMRect, elementId: string): number {
  const overlay = document.getElementById(elementId);
  if (!overlay) {
    return 0;
  }
  const rect = overlay.getBoundingClientRect();
  if (!hasOverlap(mapRect, rect)) {
    return 0;
  }
  return Math.max(0, mapRect.right - Math.max(rect.left, mapRect.left));
}

function getBottomOcclusion(mapRect: DOMRect, elementId: string): number {
  const overlay = document.getElementById(elementId);
  if (!overlay) {
    return 0;
  }
  const rect = overlay.getBoundingClientRect();
  if (!hasOverlap(mapRect, rect)) {
    return 0;
  }
  return Math.max(0, mapRect.bottom - Math.max(rect.top, mapRect.top));
}

function fitRouteBounds(map: MapLibreMap, coordinates: Coordinates[]): void {
  if (coordinates.length < 2) {
    return;
  }

  const bounds = new maplibregl.LngLatBounds(
    [coordinates[0].lng, coordinates[0].lat],
    [coordinates[0].lng, coordinates[0].lat]
  );

  for (const point of coordinates) {
    bounds.extend([point.lng, point.lat]);
  }

  const container = map.getContainer();
  const width = container.clientWidth;
  const height = container.clientHeight;
  const mapRect = container.getBoundingClientRect();
  const isDesktop = width >= 1024;
  const searchOcclusion = getTopOcclusion(mapRect, "location-search-overlay");
  const panelOcclusion = isDesktop ? getLeftOcclusion(mapRect, "restaurant-panel") : 0;
  const detailOcclusion = isDesktop ? getRightOcclusion(mapRect, "restaurant-detail-panel") : 0;
  const mobileSheetOcclusion = isDesktop ? 0 : getBottomOcclusion(mapRect, "mobile-sheet-panel");
  const boundaryTop = Math.max(0, searchOcclusion);
  const boundaryLeft = Math.max(0, panelOcclusion);
  const boundaryRight = Math.max(0, detailOcclusion);

  const padding = {
    // Hard boundaries requested by product behavior:
    // desktop left starts at panel's right edge; top starts at search bar bottom.
    // Also reserve selected-marker expanded card overhang so it stays fully visible.
    top: isDesktop
      ? Math.max(16, boundaryTop + SELECTED_CARD_TOP_OVERHANG_PX)
      : Math.max(90, boundaryTop + SELECTED_CARD_TOP_OVERHANG_PX),
    right: isDesktop ? Math.max(32, boundaryRight + 42) : Math.max(24, Math.round(width * 0.06)),
    bottom: isDesktop ? Math.max(56, Math.round(height * 0.12)) : Math.max(128, mobileSheetOcclusion + 28),
    left: isDesktop
      ? Math.max(24, boundaryLeft + SELECTED_CARD_LEFT_OVERHANG_PX)
      : Math.max(24, Math.round(width * 0.08))
  };
  const totalDistance = routeDistanceMeters(coordinates);
  map.fitBounds(bounds, {
    padding,
    duration: 500,
    maxZoom: routeMaxZoom(totalDistance)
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
        "fill-extrusion-color": "#C8D7E6",
        "fill-extrusion-height": ["number", ["get", "render_height"], ["get", "height"], 0],
        "fill-extrusion-base": ["number", ["get", "render_min_height"], ["get", "min_height"], 0],
        "fill-extrusion-opacity": 0.82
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

  if (map.getLayer(RESTAURANT_TOWER_LAYER_ID)) {
    map.setLayoutProperty(RESTAURANT_TOWER_LAYER_ID, "visibility", is3D ? "visible" : "none");
  }
  if (map.getLayer(RESTAURANT_SELECTED_TOWER_LAYER_ID)) {
    map.setLayoutProperty(RESTAURANT_SELECTED_TOWER_LAYER_ID, "visibility", is3D ? "visible" : "none");
  }
  if (map.getLayer(RESTAURANT_SELECTED_TOWER_STROKE_LAYER_ID)) {
    map.setLayoutProperty(RESTAURANT_SELECTED_TOWER_STROKE_LAYER_ID, "visibility", is3D ? "visible" : "none");
  }
  if (map.getLayer(RESTAURANT_TOWER_SHINE_LAYER_ID)) {
    map.setLayoutProperty(RESTAURANT_TOWER_SHINE_LAYER_ID, "visibility", is3D ? "visible" : "none");
  }
  if (map.getLayer(RESTAURANT_SELECTED_TOWER_SHINE_LAYER_ID)) {
    map.setLayoutProperty(RESTAURANT_SELECTED_TOWER_SHINE_LAYER_ID, "visibility", is3D ? "visible" : "none");
  }
  if (map.getLayer(RESTAURANT_HALO_LAYER_ID)) {
    map.setLayoutProperty(RESTAURANT_HALO_LAYER_ID, "visibility", "none");
  }
  if (map.getLayer(RESTAURANT_SELECTED_DOT_SHADOW_LAYER_ID)) {
    map.setLayoutProperty(RESTAURANT_SELECTED_DOT_SHADOW_LAYER_ID, "visibility", is3D ? "none" : "visible");
  }
  if (map.getLayer(RESTAURANT_DOT_LAYER_ID)) {
    map.setLayoutProperty(RESTAURANT_DOT_LAYER_ID, "visibility", is3D ? "none" : "visible");
  }
}

function markerNode(restaurant: RestaurantWithPrediction, selectedRestaurantId: string | null, showLabels: boolean): HTMLDivElement {
  const isSelected = restaurant.id === selectedRestaurantId;
  const isDimmed = selectedRestaurantId !== null && !isSelected;
  const ordersAhead = ordersAheadValue(restaurant);
  const tone = restaurantTone(restaurant);
  const node = document.createElement("div");
  node.style.position = "relative";
  node.style.width = "0";
  node.style.height = "0";
  node.style.cursor = "pointer";
  node.style.fontFamily = "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif";
  node.style.zIndex = isSelected ? "3" : "1";
  node.style.opacity = isDimmed ? "0.28" : "1";
  node.style.filter = isDimmed ? "grayscale(0.85) saturate(0.35)" : isSelected ? "saturate(1.25)" : "none";

  const countLabel = showLabels
    ? `<div style="position:absolute;left:0;top:-46px;transform:translateX(-50%);display:grid;place-items:center;width:${isSelected ? 34 : 28}px;height:${isSelected ? 34 : 28}px;border-radius:999px;background:#fff;color:#0f172a;font-size:${isSelected ? 14 : 12}px;font-weight:900;box-shadow:${isSelected ? `0 0 0 3px ${tone}, 0 12px 24px rgba(15,23,42,.18)` : "0 7px 16px rgba(15,23,42,.14)"};pointer-events:none;">${ordersAhead}</div>`
    : "";
  const nameLabel = showLabels
    ? `<div style="position:absolute;left:0;top:12px;transform:translateX(-50%);max-width:${isSelected ? 138 : 112}px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:${isSelected ? `2px solid ${tone}` : "1px solid rgba(178,182,189,.35)"};border-radius:999px;background:rgba(255,255,255,.94);box-shadow:0 5px 14px rgba(15,23,42,.12);padding:${isSelected ? "7px 10px" : "5px 8px"};font-size:${isSelected ? 12 : 10}px;font-weight:900;line-height:1;color:#111827;pointer-events:auto;">${restaurant.name}</div>`
    : "";

  node.innerHTML = `
    ${countLabel}
    ${nameLabel}
  `;
  return node;
}

function userLocationMarkerNode(): HTMLDivElement {
  const node = document.createElement("div");
  node.style.width = "38px";
  node.style.height = "50px";
  node.style.cursor = "pointer";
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

export function MapView({
  center,
  restaurants,
  selectedRestaurantId,
  routeSummary,
  daypart,
  showLabels,
  onSelectRestaurant,
  onLocationChange,
  onSelectedMarkerAnchorChange
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const userMarkerRef = useRef<MapLibreMarker | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const onSelectRestaurantRef = useRef(onSelectRestaurant);
  const onLocationChangeRef = useRef(onLocationChange);
  const restaurantsRef = useRef(restaurants);
  const selectedRestaurantIdRef = useRef(selectedRestaurantId);
  const routeSummaryRef = useRef(routeSummary);
  const [is3D, setIs3D] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const styleUrl = getTomTomStyleUrl();
  const controlButtonClass =
    "flex h-10 w-10 items-center justify-center text-sm font-medium text-[#3b3d45] transition hover:bg-[#f1f2f3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2264d6]";

  useEffect(() => {
    onSelectRestaurantRef.current = onSelectRestaurant;
  }, [onSelectRestaurant]);

  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  useEffect(() => {
    restaurantsRef.current = restaurants;
  }, [restaurants]);

  useEffect(() => {
    selectedRestaurantIdRef.current = selectedRestaurantId;
  }, [selectedRestaurantId]);

  useEffect(() => {
    routeSummaryRef.current = routeSummary;
  }, [routeSummary]);

  const updateSelectedAnchorFor = (
    map: MapLibreMap,
    restaurantList: RestaurantWithPrediction[],
    restaurantId: string | null
  ) => {
    if (!restaurantId) {
      onSelectedMarkerAnchorChange(null);
      return;
    }
    const selectedRestaurant = restaurantList.find((restaurant) => restaurant.id === restaurantId);
    if (!selectedRestaurant) {
      onSelectedMarkerAnchorChange(null);
      return;
    }
    const point = map.project([selectedRestaurant.position.lng, selectedRestaurant.position.lat]);
    onSelectedMarkerAnchorChange({ x: point.x, y: point.y });
  };

  const updateSelectedAnchor = () => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    updateSelectedAnchorFor(map, restaurantsRef.current, selectedRestaurantIdRef.current);
  };

  const syncSelectionAcrossMapMode = (nextIs3D: boolean) => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    const currentRestaurants = restaurantsRef.current;
    const currentSelectedId = selectedRestaurantIdRef.current;
    const currentRoute = routeSummaryRef.current;
    const currentSelectedRestaurant = currentSelectedId
      ? currentRestaurants.find((restaurant) => restaurant.id === currentSelectedId)
      : null;

    applyMapMode(map, nextIs3D);
    updateRestaurantLayers(map, currentRestaurants, currentSelectedId, nextIs3D);
    if (currentSelectedRestaurant && currentRoute && currentRoute.coordinates.length >= 2) {
      updateRouteLine(map, currentRoute, center, currentSelectedRestaurant.position);
    } else {
      clearRouteLine(map);
    }
    updateSelectedAnchorFor(map, currentRestaurants, currentSelectedId);
  };

  const handleMapModeToggle = () => {
    setIs3D((previousMode) => {
      const nextMode = !previousMode;
      window.requestAnimationFrame(() => syncSelectionAcrossMapMode(nextMode));
      return nextMode;
    });
  };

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
      draggable: false,
      anchor: "bottom"
    })
      .setLngLat([center.lng, center.lat])
      .addTo(map);

    userMarkerRef.current = userMarker;
    const handleMapClick = (event: maplibregl.MapMouseEvent) => {
      const clickableLayers = [
        RESTAURANT_SELECTED_TOWER_LAYER_ID,
        RESTAURANT_SELECTED_TOWER_STROKE_LAYER_ID,
        RESTAURANT_TOWER_LAYER_ID,
        RESTAURANT_SELECTED_DOT_SHADOW_LAYER_ID,
        RESTAURANT_DOT_LAYER_ID
      ].filter((layerId) => map.getLayer(layerId));
      if (clickableLayers.length > 0) {
        const features = map.queryRenderedFeatures(event.point, { layers: clickableLayers });
        const restaurantId = features.find((feature) => typeof feature.properties?.restaurantId === "string")?.properties?.restaurantId;
        if (typeof restaurantId === "string") {
          onSelectRestaurantRef.current(restaurantId);
          return;
        }
      }
      onLocationChangeRef.current({ lat: event.lngLat.lat, lng: event.lngLat.lng });
    };
    map.on("click", handleMapClick);

    return () => {
      clearRouteLine(map);
      map.off("click", handleMapClick);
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
      onSelectedMarkerAnchorChange(null);
      return;
    }

    updateSelectedAnchor();
    map.on("move", updateSelectedAnchor);
    map.on("zoom", updateSelectedAnchor);
    return () => {
      map.off("move", updateSelectedAnchor);
      map.off("zoom", updateSelectedAnchor);
    };
  }, [restaurants, selectedRestaurantId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    const syncRestaurants = () => {
      updateRestaurantLayers(map, restaurants, selectedRestaurantId, is3D);
    };

    if (map.isStyleLoaded()) {
      applyMapMode(map, is3D);
      syncRestaurants();
      return;
    }

    map.once("load", () => {
      applyMapMode(map, is3D);
      syncRestaurants();
    });
  }, [is3D, restaurants, selectedRestaurantId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    const syncRoute = () => {
      const selectedRestaurant = selectedRestaurantId
        ? restaurants.find((restaurant) => restaurant.id === selectedRestaurantId)
        : null;
      if (selectedRestaurant && routeSummary && routeSummary.coordinates.length >= 2) {
        updateRouteLine(map, routeSummary, center, selectedRestaurant.position);
        fitRouteBounds(map, routeSummary.coordinates);
      } else {
        clearRouteLine(map);
      }
    };

    if (map.isStyleLoaded()) {
      syncRoute();
      return;
    }

    map.once("load", syncRoute);
  }, [center, restaurants, routeSummary, selectedRestaurantId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    if (map.isStyleLoaded()) {
      updateRestaurantLayers(map, restaurants, selectedRestaurantId, is3D);
    }

    if (is3D) {
      updateSelectedAnchor();
      return;
    }

    for (const restaurant of restaurants) {
      const el = markerNode(restaurant, selectedRestaurantId, showLabels);
      el.addEventListener("click", (event) => {
        event.stopPropagation();
        onSelectRestaurant(restaurant.id);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([restaurant.position.lng, restaurant.position.lat])
        .addTo(map);

      markersRef.current.push(marker);
    }
    updateSelectedAnchor();
  }, [is3D, onSelectRestaurant, restaurants, selectedRestaurantId, showLabels]);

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

  return (
    <div className={`map-shell map-shell--${daypart} relative h-full w-full`}>
      <div
        ref={containerRef}
        className="h-full w-full [&_.maplibregl-ctrl-group]:hidden [&_.maplibregl-ctrl-top-right]:hidden [&_.maplibregl-ctrl-bottom-right]:hidden"
      />
      <div
        className="absolute right-3 bottom-24 lg:bottom-6 flex flex-col overflow-hidden rounded-[5px] border border-[rgba(178,182,189,0.4)] bg-white shadow-[0_1px_1px_rgba(97,104,117,0.05),0_2px_2px_rgba(97,104,117,0.05)]"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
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
          onClick={handleMapModeToggle}
          className={`${controlButtonClass} border-t border-[rgba(178,182,189,0.4)]`}
        >
          {is3D ? "2D" : "3D"}
        </button>
      </div>
    </div>
  );
}
