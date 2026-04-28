import { useEffect } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import type { Coordinates, RestaurantWithPrediction } from "../types";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow
});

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

export function MapView({ center, restaurants, selectedRestaurantId, onSelectRestaurant }: MapViewProps) {
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={15} className="h-full w-full" scrollWheelZoom>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <RecenterMap center={center} />

      <Circle
        center={[center.lat, center.lng]}
        radius={220}
        pathOptions={{
          color: "#0ea5e9",
          fillColor: "#7dd3fc",
          fillOpacity: 0.25
        }}
      />

      {restaurants.map((restaurant) => {
        const isSelected = restaurant.id === selectedRestaurantId;

        return (
          <Marker
            key={restaurant.id}
            position={[restaurant.position.lat, restaurant.position.lng]}
            eventHandlers={{
              click: () => onSelectRestaurant(restaurant.id)
            }}
          >
            <Popup>
              <div className="space-y-1 text-sm">
                <p className="font-semibold">{restaurant.name}</p>
                <p>
                  {restaurant.category} · {restaurant.isOpen ? "Open" : "Closed"}
                </p>
                <p>Wait: {restaurant.prediction.waitTimeRange[0]}-{restaurant.prediction.waitTimeRange[1]} min</p>
                {isSelected ? <p className="font-semibold text-sky-700">Selected</p> : null}
              </div>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
