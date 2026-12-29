import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { CHECKIN_METRES, metres } from "../convex/lib/geo";
import { badgesOf, isWon } from "./badges";
import { Hud } from "./Hud";
import { WORTH, away, minutes, reason, type Position } from "./lib";
import { Panel } from "./Panel";
import Reward from "./Reward";
import { useSession } from "./session";
import type { TripData } from "./Trip";
import { Icon, Pip, Ring, Says, Tile, Xp, type IconName } from "./ui";
import { followMe, useHere, useRefused } from "./world/location";
import { along, useRoute, type Mode } from "./world/route";
import { useScene } from "./world/scene";

const modes: [Mode, string][] = [["walk", "Walk"], ["bicycle", "Cycle"], ["drive", "Drive"]];
const arrow = (text: string): IconName => (/\bleft\b/i.test(text) ? "turnLeft" : /\bright\b/i.test(text) ? "turnRight" : /destination|arrive/i.test(text) ? "flag" : "ahead");

/** On the way to one quest: the route, the next turn, and the check-in at the end. */
export default function Go({ data, tripId, quest, onEnd }: { data: TripData; tripId: Id<"trips">; quest: TripData["quests"][number]; onEnd: () => void }) {
  const session = useSession();
  const here = useHere();
  const refused = useRefused();
  const { stop } = quest;
  const target = stop.lat !== undefined && stop.lng !== undefined ? { lat: stop.lat, lng: stop.lng } : null;
  const gap = here && target ? metres(here, target) : Infinity;
  const [picked, setPicked] = useState<Mode>();
  const mode = picked ?? (gap > 5000 && Number.isFinite(gap) ? "drive" : "walk");
  const [origin, setOrigin] = useState<Position | null>(here);
  const asked = useRef(0);
  const [won, setWon] = useState<{ gained: number; verified: boolean; before: number; had: string[] } | null>(null);

  useEffect(() => void followMe(), []);
  const arrived = gap <= CHECKIN_METRES;
  const reachable = target && Number.isFinite(gap) && gap < 200_000 && !arrived;
  const { data: route, isPending, isError } = useRoute(target ? [target] : [], mode, reachable ? origin : null);
  const way = route && here ? along(route, here) : null;
  // Ask for a fresh route only after really straying from this one.
  useEffect(() => {
    if (!here) return;
    if (!origin || (way && way.off > 80 && Date.now() - asked.current > 15_000)) {
      asked.current = Date.now();
      setOrigin(here);
    }
  }, [here, origin, way && way.off > 80]);

  useScene(
    {
      place: data.city.lat !== undefined && data.city.lng !== undefined ? { key: data.trip.cityKey, lat: data.city.lat, lng: data.city.lng } : target && { key: data.trip.cityKey, ...target },
      pins: target ? [{ id: quest._id, ...target, name: stop.name, kind: stop.kind, photo: stop.photo, taken: true, rank: 1 }] : [],
      selected: quest._id,
      line: reachable ? route?.line : undefined,
      target: target ?? undefined,
    },
    [quest._id, route, Boolean(reachable), data.city.lat],
  );

  const { data: passport } = useQuery(convexQuery(api.users.passport, session.auth));
  const checkIn = useConvexMutation(api.checkins.checkIn);
  const arrive = useMutation({
    mutationFn: async () => {
      const at = await followMe();
      return { ...(await checkIn({ ...session.auth, tripId, questId: quest._id, ...(at ?? {}) })), before: session.points, had: passport ? badgesOf(passport).filter(isWon).map((b) => b.id) : [] };
    },
    onSuccess: ({ method, gained, before, had }) => {
      setWon({ gained, verified: method === "verified", before, had });
      navigator.vibrate?.(method === "verified" ? [30, 60, 30, 60, 80] : 25);
    },
  });
  const worth = WORTH[quest.type];

  return (
    <>
      <Hud>
        {way && reachable ? (
          <div className="way" aria-live="polite">
            <span className="turn"><Icon name={arrow(way.next.text)} /></span>
            <span className="grow stack" style={{ gap: 5 }}>
              <strong>{way.toNext > 12 ? `In ${away(way.toNext)}` : "Now"}</strong>
              <span style={{ opacity: 0.92, fontWeight: 550 }}>{way.next.text}</span>
            </span>
          </div>
        ) : arrived ? (
          <div className="way" style={{ background: "var(--lime)", color: "var(--ink)", paddingBlock: 2 }}><Pip pose="cheer" size={76} /><strong>You made it!</strong></div>
        ) : null}
      </Hud>
      <Panel label={`On the way to ${stop.name}`} fit dock={false}>
        <div className="stack" style={{ gap: 16 }}>
          <div className="row" style={{ gap: 14 }}>
            <Ring value={arrived ? 1 : (way?.share ?? 0)} size={74}><Tile kind={stop.kind} photo={stop.photo} size={50} /></Ring>
            <div className="grow">
              <h1 style={{ fontSize: 21 }}>{stop.name}</h1>
              <p className="quiet" aria-live="polite">{arrived ? "You are right here" : way ? `${minutes(route!.seconds * (way.left / Math.max(1, route!.metres)))}, ${away(way.left)}` : Number.isFinite(gap) ? `${away(gap)} away` : quest.type === "main" ? "Main quest" : "Side quest"}</p>
            </div>
            <button className="round soft" aria-label="Stop" onClick={onEnd}><Icon name="close" /></button>
          </div>

          {!target ? (
            <Says pose="think">Nobody has pinned this one down yet, so I can't draw the way. You can still mark it visited.</Says>
          ) : refused || (!here && !navigator.geolocation) ? (
            <Says pose="oops">I can't see where you are, so I can't draw the way. Allow location for this site and I'll pick it up.</Says>
          ) : !here ? (
            <Says pose="search" busy>Looking for you. Your phone may ask if that's all right.</Says>
          ) : gap >= 200_000 ? (
            <Says pose="think">That's {away(gap)} away. Get to the city first and I'll walk you the rest.</Says>
          ) : reachable && !isPending && !route ? (
            <Says pose="oops">{isError ? "I couldn't get the route. Try another way of travelling." : "I found no way there like that. Try another way of travelling."}</Says>
          ) : null}

          {reachable && (
            <div className="segments" role="group" aria-label="How you travel">
              {modes.map(([key, label]) => <button key={key} aria-pressed={mode === key} onClick={() => setPicked(key)}><span className="row" style={{ justifyContent: "center", gap: 7 }}><Icon name={key} /> {label}</span></button>)}
            </div>
          )}
          <div>
            <button className={`btn full ${arrived ? "" : "soft"}`} disabled={arrive.isPending} onClick={() => arrive.mutate()}>{arrive.isPending ? "Checking" : arrived ? "Check in" : "Check in from here"} <Xp n={arrived ? worth.near : worth.far} /></button>
            {!arrived && <p className="small quiet" style={{ textAlign: "center" }}>{worth.near} XP if you check in within {CHECKIN_METRES} metres.</p>}
          </div>
          {arrive.isError && <p className="error" role="alert">{reason(arrive.error)}</p>}
        </div>
      </Panel>
      {won && <Reward {...won} quest={quest} tripId={tripId} cityKey={data.trip.cityKey} onClose={onEnd} />}
    </>
  );
}
