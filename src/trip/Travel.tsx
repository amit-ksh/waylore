import type { ReactNode } from "react";
import type { Doc } from "../../convex/_generated/dataModel";
import { legText, travelText } from "../../shared/season";
import { away } from "../lib";
import { Icon } from "../ui";
import { useDay } from "../world/route";

type Stop = Doc<"quests">["stop"];
/** Where the stops are. One with no known position is left out, and the way goes on to the next. */
export const spots = (stops: Stop[]) => stops.map(({ lat, lng }) => (lat === undefined || lng === undefined ? null : { lat, lng }));

/** Works out a day's travel, and hands back what to show under each stop. */
export function Travel({ stops, show, children }: { stops: Stop[]; show: boolean; children: (leg: (externalId: string) => ReactNode, total: string) => ReactNode }) {
  const { data } = useDay(show ? spots(stops) : null);
  const placed = stops.filter((s) => s.lat !== undefined);
  const leg = (externalId: string) => {
    const l = data?.legs[placed.findIndex((s) => s.externalId === externalId)];
    return l ? <li className="leg"><Icon name={l.mode} /> {legText(l)}, {away(l.metres)}</li> : null;
  };
  return children(leg, travelText(data?.legs ?? []));
}
