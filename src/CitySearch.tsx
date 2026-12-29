import { go } from "./lib";
import { Icon } from "./ui";

export default function CitySearch({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  return (
    <form
      role="search"
      className="field"
      onSubmit={(e) => {
        e.preventDefault();
        const city = String(new FormData(e.currentTarget).get("city")).trim();
        if (!city) return;
        (document.activeElement as HTMLElement | null)?.blur();
        onDone?.();
        go(`/explore?city=${encodeURIComponent(city)}`);
      }}
    >
      <Icon name="search" />
      <input name="city" aria-label="City" placeholder="Name any city" autoComplete="off" enterKeyHint="search" autoFocus={autoFocus} required />
      <button className="round lime" aria-label="Explore"><Icon name="send" /></button>
    </form>
  );
}
