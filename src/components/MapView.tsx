import { useEffect } from "react";
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import type { Coordinates, RestaurantWithPrediction } from "../types";

type MapViewProps = {
  center: Coordinates;
  restaurants: RestaurantWithPrediction[];
  selectedRestaurantId: string | null;
  onSelectRestaurant: (restaurantId: string) => void;
};

function RecenterMap({ center }: { center: Coordinates }) {
  const map = useMap();

  useEffect(() => {
    map.setView([center.lat, center.lng], map.getZoom(), { animate: true });
  }, [center, map]);

  return null;
}

function markerColor(waitMax: number): string {
  if (waitMax <= 15) {
    return "#78C972";
  }
  if (waitMax <= 30) {
    return "#F5B700";
  }
  return "#FF7A2F";
}

export function MapView({ center, restaurants, selectedRestaurantId, onSelectRestaurant }: MapViewProps) {
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={14} className="h-full w-full" zoomControl={false} scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
      />
      <RecenterMap center={center} />

      <Circle center={[center.lat, center.lng]} radius={120} pathOptions={{ color: "#3B82F6", fillColor: "#3B82F6", fillOpacity: 0.28 }} />

      {restaurants.map((restaurant) => {
        const isSelected = restaurant.id === selectedRestaurantId;
        const color = markerColor(restaurant.prediction.waitTimeRange[1]);
        return (
          <CircleMarker
            key={restaurant.id}
            center={[restaurant.position.lat, restaurant.position.lng]}
            radius={isSelected ? 13 : 11}
            pathOptions={{ color: "#fff", weight: 3, fillColor: color, fillOpacity: 0.98 }}
            eventHandlers={{ click: () => onSelectRestaurant(restaurant.id) }}
          >
            <Popup>
              <div className="space-y-1 text-sm">
                <p className="font-semibold">{restaurant.name}</p>
                <p>
                  {restaurant.category} - {restaurant.isOpen ? "Open" : "Closed"}
                </p>
                <p>Wait: {restaurant.prediction.waitTimeRange[0]}-{restaurant.prediction.waitTimeRange[1]} min</p>
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
