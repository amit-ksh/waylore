import { go } from "./lib";
import { Icon } from "./ui";

export default function CitySearch({ autoFocus, flat, onDone }: { autoFocus?: boolean; flat?: boolean; onDone?: () => void }) {
  return (
    <form
      role="search"
      className={`field ${flat ? "flat" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        const city = String(new FormData(e.currentTarget).get("city")).trim();
        if (!city) return;
        onDone?.();
        go(`/explore?city=${encodeURIComponent(city)}`);
      }}
    >
      <Icon name="search" />
      <input name="city" aria-label="City" placeholder="Name a city" autoComplete="off" enterKeyHint="search" autoFocus={autoFocus} required />
      <button className="round green" aria-label="Explore"><Icon name="next" /></button>
    </form>
  );
}
