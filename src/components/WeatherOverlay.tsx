import type { WeatherCondition } from "../services/weatherService";

type WeatherOverlayProps = {
  condition: WeatherCondition;
};

export function WeatherOverlay({ condition }: WeatherOverlayProps) {
  return (
    <div className={`weather-overlay weather-overlay--${condition}`} aria-hidden="true">
      <div className="weather-overlay__sky" />
      <div className="weather-overlay__cloud weather-overlay__cloud--one" />
      <div className="weather-overlay__cloud weather-overlay__cloud--two" />
      <div className="weather-overlay__rain weather-overlay__rain--near" />
      <div className="weather-overlay__rain weather-overlay__rain--far" />
      <div className="weather-overlay__lightning" />
    </div>
  );
}
