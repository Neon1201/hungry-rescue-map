import type { WeatherCondition } from "../services/weatherService";
import type { Daypart } from "../types";

type WeatherOverlayProps = {
  condition: WeatherCondition;
  daypart: Daypart;
};

export function WeatherOverlay({ condition, daypart }: WeatherOverlayProps) {
  return (
    <div className={`weather-overlay weather-overlay--${condition} weather-overlay--${daypart}`} aria-hidden="true">
      <div className="weather-overlay__sky" />
      <div className="weather-overlay__storm-clouds" />
      <div className="weather-overlay__droplets" />
      <div className="weather-overlay__rain weather-overlay__rain--near" />
      <div className="weather-overlay__rain weather-overlay__rain--far" />
      <div className="weather-overlay__lightning" />
    </div>
  );
}
