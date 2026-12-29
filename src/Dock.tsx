import { useGuide } from "./Guide";
import { go } from "./lib";
import { Icon, Pip } from "./ui";

// The Map tab goes back to the city last looked at, as a map app should.
let lastCity = "";
export const rememberCity = (key: string) => (lastCity = key);

export function Dock({ page }: { page: string }) {
  const guide = useGuide();
  const at = (...pages: string[]) => (pages.includes(page) ? "page" : undefined);
  const onMap = page === "" || page === "explore";
  return (
    <div className="dock">
      <nav aria-label="Main">
        <button onClick={() => go(onMap || !lastCity ? "/" : `/explore?city=${encodeURIComponent(lastCity)}`)} aria-current={at("", "explore")} aria-label="Map" title="Map"><Icon name="globe" /><span>Map</span></button>
        <button onClick={() => go("/trips")} aria-current={at("trips", "trip", "join", "callback")} aria-label="Quests" title="Quests"><Icon name="flag" /><span>Quests</span></button>
        <button onClick={() => go("/me")} aria-current={at("me")} aria-label="Passport" title="Passport"><Icon name="passport" /><span>Passport</span></button>
      </nav>
      <button className="ask" onClick={() => guide.open()} aria-label="Ask Pip" title="Ask Pip"><Pip size={92} /></button>
    </div>
  );
}
