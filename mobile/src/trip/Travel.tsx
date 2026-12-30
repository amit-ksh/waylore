import type { ReactNode } from "react";
import { View } from "react-native";
import type { Doc } from "../../../convex/_generated/dataModel";
import { away } from "../../../shared/play";
import { legText, travelText } from "../../../shared/season";
import { c, s } from "../theme";
import { Icon, Quiet } from "../ui";
import { useDay } from "../world/route";

type Stop = Doc<"quests">["stop"];
/** Where the stops are. One with no known position is left out, and the way goes on to the next. */
export const spots = (stops: Stop[]) => stops.map(({ lat, lng }) => (lat === undefined || lng === undefined ? null : { lat, lng }));

/** Works out a day's travel, and hands back what to show under each stop. */
export function Travel({ stops, show, indent, children }: { stops: Stop[]; show: boolean; indent: number; children: (leg: (externalId: string) => ReactNode, total: string) => ReactNode }) {
  const { data } = useDay(show ? spots(stops) : null);
  const placed = stops.filter((x) => x.lat !== undefined);
  const leg = (externalId: string) => {
    const l = data?.legs[placed.findIndex((x) => x.externalId === externalId)];
    return l ? <View style={[s.row, { gap: 7, marginLeft: indent, paddingLeft: 14, borderLeftWidth: 3, borderLeftColor: c.wellEdge }]}><Icon name={l.mode} size={17} color={c.ink2} /><Quiet>{legText(l)}, {away(l.metres)}</Quiet></View> : null;
  };
  return children(leg, travelText(data?.legs ?? []));
}
