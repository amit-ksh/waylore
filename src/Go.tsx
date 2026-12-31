import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { CHECKIN_METRES, checkinArea, metres } from "../convex/lib/geo";
import { badgesOf, isWon } from "./badges";
import { Hud } from "./Hud";
import { away, isoDay, minutes, reason, worthOf, type Position } from "./lib";
import { checkInLater, useOnline } from "./offline";
import { Panel } from "./Panel";
import Reward, { type Daily } from "./Reward";
import { useSession } from "./session";
import { canSpeak, hush, say, setVoice, voiceOn } from "./speech";
import type { TripData } from "./Trip";
import { Icon, Pip, Ring, Says, Tile, Xp, useToast, type IconName } from "./ui";
import { followMe, useHere, useRefused } from "./world/location";
import { along, useRoute, type Mode } from "./world/route";
import { useScene } from "./world/scene";
import { useCrew } from "./world/crew";

const modes: [Mode, string][] = [["walk", "Walk"], ["bicycle", "Cycle"], ["drive", "Drive"]];
const arrow = (text: string): IconName => (/\bleft\b/i.test(text) ? "turnLeft" : /\bright\b/i.test(text) ? "turnRight" : /destination|arrive/i.test(text) ? "flag" : "ahead");

/** On the way to one quest: the route, the next turn, and the check-in at the end. */
export default function Go({ data, tripId, quest, onEnd }: { data: TripData; tripId: Id<"trips">; quest: TripData["quests"][number]; onEnd: () => void }) {
  const session = useSession();
  const here = useHere();
  const refused = useRefused();
  const { stop } = quest;
  const area = checkinArea(stop, data.city);
  const target = area?.pinned ? area : null;
  const gap = here && target ? metres(here, target) : Infinity;
  const [picked, setPicked] = useState<Mode>();
  const mode = picked ?? (gap > 5000 && Number.isFinite(gap) ? "drive" : "walk");
  const [origin, setOrigin] = useState<Position | null>(here);
  const asked = useRef(0);
  const [won, setWon] = useState<{ gained: number; verified: boolean; before: number; had: string[]; dailies: Daily[]; streak: number } | null>(null);
  const toast = useToast();
  const online = useOnline();
  const crew = useCrew(data.members.length > 1 ? tripId : undefined);
  const [voice, setVoiceNow] = useState(voiceOn);

  useEffect(() => void followMe(), []);
  const arrived = gap <= CHECKIN_METRES;
  // A big park can be checked into from its gate, while the directions carry on.
  const near = Boolean(here && area && metres(here, area) <= area.radius);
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
      place: data.city.lat !== undefined && data.city.lng !== undefined ? { key: data.trip.cityKey, lat: data.city.lat, lng: data.city.lng, reach: data.city.reach } : target && { key: data.trip.cityKey, lat: target.lat, lng: target.lng },
      pins: target ? [{ id: quest._id, lat: target.lat, lng: target.lng, name: stop.name, kind: stop.kind, photo: stop.photo, taken: true, rank: 1 }] : [],
      selected: quest._id,
      line: reachable ? route?.line : undefined,
      target: target ?? undefined,
      crew: crew.others,
    },
    [crew.others.map((c) => `${c.id}${c.lat}${c.lng}`).join(), quest._id, route, Boolean(reachable), data.city.lat],
  );

  // Turns are read out as they come up: once when they become next, and again close by.
  const said = useRef("");
  const close = way ? way.toNext < 40 : false;
  const line = arrived ? `You made it to ${stop.name}. Check in!` : way && reachable ? `${close || way.toNext < 12 ? "" : `In ${away(way.toNext).replace(" km", " kilometres").replace(" m", " metres")}, `}${way.next.text}` : "";
  const cue = arrived ? "arrived" : way && reachable ? `${way.next.text}${close}` : "";
  useEffect(() => {
    if (!voice || !cue || said.current === cue) return;
    said.current = cue;
    say(line);
  }, [voice, cue]);
  useEffect(() => hush, []);

  const { data: passport } = useQuery(convexQuery(api.users.passport, session.auth));
  const checkIn = useConvexMutation(api.checkins.checkIn);
  const arrive = useMutation({
    mutationFn: async () => {
      const at = await followMe();
      return { ...(await checkIn({ ...session.auth, tripId, questId: quest._id, day: isoDay(), ...(at ?? {}) })), before: session.points, had: passport ? badgesOf(passport).filter(isWon).map((b) => b.id) : [] };
    },
    onSuccess: ({ method, gained, before, had, dailies, streak }) => {
      setWon({ gained, verified: method === "verified", before, had, dailies, streak });
      navigator.vibrate?.(method === "verified" ? [30, 60, 30, 60, 80] : 25);
    },
  });
  const hint = !area ? "This place has no spot on the map, so it can't be checked into." : near ? "" : !here ? "You can check in once I can see you're there." : target ? `You can check in within ${away(area.radius)}. You're ${away(gap)} from it.` : `You can check in once you're in ${data.city.name}.`;
  const press = async () => {
    if (online) return arrive.mutate();
    const at = await followMe();
    checkInLater({ tripId, questId: quest._id, name: stop.name, day: isoDay(), ...(at ?? {}) });
    onEnd();
    // After leaving, since changing screens clears messages.
    toast({ text: "Saved. It counts as soon as you're back online." });
  };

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
            {canSpeak && reachable && <button className="round soft" aria-pressed={voice} aria-label={voice ? "Turn spoken directions off" : "Turn spoken directions on"} onClick={() => { said.current = ""; setVoice(!voice); setVoiceNow(!voice); }}><Icon name={voice ? "sound" : "mute"} /></button>}
            <button className="round soft" aria-label="Stop" onClick={onEnd}><Icon name="close" /></button>
          </div>

          {!target ? (
            <Says pose="think">The map doesn't know this one, so I can't draw the way. Ask around, and check in while you're in {data.city.name}.</Says>
          ) : refused || (!here && !navigator.geolocation) ? (
            <Says pose="oops">I can't see where you are, so I can't draw the way. Allow location for this site and I'll pick it up.</Says>
          ) : !here ? (
            <Says pose="search" busy>Looking for you. Your phone may ask if that's all right.</Says>
          ) : gap >= 200_000 ? (
            <Says pose="think">That's {away(gap)} away. Get to the city first and I'll walk you the rest.</Says>
          ) : !online ? (
            <Says pose="think">No signal, so no route. Pip on the map is you: head for the pin. You can still check in when you get there.</Says>
          ) : reachable && !isPending && !route ? (
            <Says pose="oops">{isError ? "I couldn't get the route. Try another way of travelling." : "I found no way there like that. Try another way of travelling."}</Says>
          ) : null}

          {reachable && online && (
            <div className="segments" role="group" aria-label="How you travel">
              {modes.map(([key, label]) => <button key={key} aria-pressed={mode === key} onClick={() => setPicked(key)}><span className="row" style={{ justifyContent: "center", gap: 7 }}><Icon name={key} /> {label}</span></button>)}
            </div>
          )}
          <div>
            {refused && !here ? <button className="btn full" onClick={() => void followMe()}>Turn on location</button> : <button className="btn full" disabled={!near || arrive.isPending} onClick={press}>{arrive.isPending ? "Checking" : "Check in"} <Xp n={worthOf(quest.type, stop)} /></button>}
            {hint && <p className="small quiet" style={{ textAlign: "center" }}>{hint}</p>}
          </div>
          {arrive.isError && <p className="error" role="alert">{reason(arrive.error)}</p>}
        </div>
      </Panel>
      {won && <Reward {...won} quest={quest} tripId={tripId} cityKey={data.trip.cityKey} onClose={onEnd} />}
    </>
  );
}
