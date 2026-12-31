import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import * as Haptics from "expo-haptics";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { CHECKIN_METRES, checkinArea, metres } from "../../convex/lib/geo";
import type { IconName } from "../../shared/icons";
import { along, away, badgesOf, isWon, isoDay, minutes, reason, worthOf, type Mode, type Position } from "../../shared/play";
import { Hud } from "./Hud";
import { checkInLater, useOnline } from "./offline";
import { Card } from "./Panel";
import Reward, { type Won } from "./Reward";
import { useBack } from "./router";
import { useSession } from "./session";
import { hush, say, setVoice, voiceOn } from "./speech";
import { c, s, shadow } from "./theme";
import type { TripData } from "./Trip";
import { Btn, Err, H1, Icon, Pip, Quiet, Ring, Round, Says, Segments, T, Tile, Xp, useToast } from "./ui";
import { useCrew } from "./world/crew";
import { followMe, useHere, useRefused } from "./world/location";
import { useRoute } from "./world/route";
import { useScene } from "./world/scene";

const modes = [["walk", "Walk", "walk"], ["bicycle", "Cycle", "bicycle"], ["drive", "Drive", "drive"]] as const;
const arrow = (text: string): IconName => (/\bleft\b/i.test(text) ? "turnLeft" : /\bright\b/i.test(text) ? "turnRight" : /destination|arrive/i.test(text) ? "flag" : "ahead");

/** On the way to one quest: the route, the next turn, and the check-in at the end. */
export default function Go({ data, tripId, quest, onEnd }: { data: TripData; tripId: Id<"trips">; quest: TripData["quests"][number]; onEnd: () => void }) {
  const session = useSession();
  const toast = useToast();
  const online = useOnline();
  const here = useHere();
  const refused = useRefused();
  const crew = useCrew(data.members.length > 1 ? tripId : undefined);
  const { stop } = quest;
  const area = checkinArea(stop, data.city);
  const target = area?.pinned ? area : null;
  const gap = here && target ? metres(here, target) : Infinity;
  const [picked, setPicked] = useState<Mode>();
  const mode = picked ?? (gap > 5000 && Number.isFinite(gap) ? "drive" : "walk");
  const [origin, setOrigin] = useState<Position | null>(here);
  const asked = useRef(0);
  const [won, setWon] = useState<Won | null>(null);
  const [voice, setVoiceNow] = useState(voiceOn);
  useBack(won ? null : onEnd);
  useEffect(() => void followMe(), []);

  const arrived = gap <= CHECKIN_METRES;
  // A big park can be checked into from its gate, while the directions carry on.
  const near = Boolean(here && area && metres(here, area) <= area.radius);
  const reachable = Boolean(target) && Number.isFinite(gap) && gap < 200_000 && !arrived;
  const { data: route, isPending, isError } = useRoute(target ? [target] : [], mode, reachable ? origin : null);
  const way = route && here ? along(route, here) : null;
  const strayed = Boolean(way && way.off > 80);
  // Ask for a fresh route only after really straying from this one.
  useEffect(() => {
    if (!here) return;
    if (!origin || (strayed && Date.now() - asked.current > 15_000)) {
      asked.current = Date.now();
      setOrigin(here);
    }
  }, [here, origin, strayed]);
  useScene(
    {
      place: data.city.lat !== undefined && data.city.lng !== undefined ? { key: data.trip.cityKey, lat: data.city.lat, lng: data.city.lng, reach: data.city.reach } : target && { key: data.trip.cityKey, lat: target.lat, lng: target.lng },
      pins: target ? [{ id: quest._id, lat: target.lat, lng: target.lng, name: stop.name, kind: stop.kind, photo: stop.photo, taken: true, rank: 1 }] : [],
      selected: quest._id,
      line: reachable ? route?.line : undefined,
      target: target ?? undefined,
      crew: crew.others,
    },
    [crew.others.map((x) => `${x.id}${x.lat}${x.lng}`).join(), quest._id, route, reachable, data.city.lat],
  );

  // Turns are read out as they come up: once when they become next, and again close by.
  const said = useRef("");
  const close = way ? way.toNext < 40 : false;
  const words = arrived ? `You made it to ${stop.name}. Check in!` : way && reachable ? `${close || way.toNext < 12 ? "" : `In ${away(way.toNext).replace(" km", " kilometres").replace(" m", " metres")}, `}${way.next.text}` : "";
  const cue = arrived ? "arrived" : way && reachable ? `${way.next.text}${close}` : "";
  useEffect(() => {
    if (!voice || !cue || said.current === cue) return;
    said.current = cue;
    say(words);
  }, [voice, cue]);
  useEffect(() => hush, []);

  const { data: passport } = useQuery(convexQuery(api.users.passport, session.auth));
  const checkIn = useConvexMutation(api.checkins.checkIn);
  const arrive = useMutation({
    mutationFn: async () => {
      const at = await followMe();
      const before = session.points;
      const had = passport ? badgesOf(passport).filter(isWon).map((b) => b.id) : [];
      return { ...(await checkIn({ ...session.auth, tripId, questId: quest._id, day: isoDay(), ...(at ?? {}) })), before, had };
    },
    onSuccess: ({ method, gained, before, had, dailies, streak }) => {
      setWon({ gained, verified: method === "verified", before, had, dailies, streak });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });
  const hint = !area ? "This place has no spot on the map, so it can't be checked into." : near ? "" : !here ? "You can check in once I can see you're there." : target ? `You can check in within ${away(area.radius)}. You're ${away(gap)} from it.` : `You can check in once you're in ${data.city.name}.`;
  const press = async () => {
    if (online) return arrive.mutate();
    const at = await followMe();
    checkInLater({ tripId, questId: quest._id, name: stop.name, day: isoDay(), ...(at ?? {}) });
    toast({ text: "Saved. It counts as soon as you're back online." });
    onEnd();
  };
  const help = !target ? `The map doesn't know this one, so I can't draw the way. Ask around, and check in while you're in ${data.city.name}.`
    : refused ? "I can't see where you are, so I can't draw the way. Allow location in your phone's settings and I'll pick it up."
    : !here ? "" : gap >= 200_000 ? `That's ${away(gap)} away. Get to the city first and I'll walk you the rest.`
    : !online && !arrived ? "No signal, so no route. Pip on the map is you: head for the pin. You can still check in when you get there."
    : reachable && !isPending && !route ? (isError ? "I couldn't get the route. Try another way of travelling." : "I found no way there like that. Try another way of travelling.") : "";

  return (
    <>
      <Hud>
        {way && reachable ? (
          <View style={[s.row, shadow, { gap: 14, padding: 12, borderRadius: 24, backgroundColor: c.ink }]} accessibilityLiveRegion="polite">
            <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.lime, alignItems: "center", justifyContent: "center" }}><Icon name={arrow(way.next.text)} size={30} /></View>
            <View style={s.grow}><T w={800} size={24} color="#fff">{way.toNext > 12 ? `In ${away(way.toNext)}` : "Now"}</T><T color="#fff" numberOfLines={2}>{way.next.text}</T></View>
          </View>
        ) : arrived ? (
          <View style={[s.row, shadow, { gap: 8, paddingHorizontal: 12, borderRadius: 24, backgroundColor: c.lime }]}><Pip pose="cheer" size={76} /><T w={800} size={24}>You made it!</T></View>
        ) : <View />}
      </Hud>
      <Card label={`On the way to ${stop.name}`} dock={false}>
        <View style={[s.row, { gap: 12 }]}>
          <Ring value={arrived ? 1 : (way?.share ?? 0)} size={70}><View style={{ borderRadius: 24, overflow: "hidden" }}><Tile kind={stop.kind} photo={stop.photo} size={48} /></View></Ring>
          <View style={s.grow}><H1 size={20} numberOfLines={2}>{stop.name}</H1><Quiet size={15}>{arrived ? "You are right here" : way ? `${minutes(route!.seconds * (way.left / Math.max(1, route!.metres)))}, ${away(way.left)}` : Number.isFinite(gap) ? `${away(gap)} away` : quest.type === "main" ? "Main quest" : "Side quest"}</Quiet></View>
          {reachable && <Round icon={voice ? "sound" : "mute"} label={voice ? "Turn spoken directions off" : "Turn spoken directions on"} style={voice && { backgroundColor: c.lime }} onPress={() => { said.current = ""; setVoice(!voice); setVoiceNow(!voice); }} />}
          <Round icon="close" label="Stop" onPress={onEnd} />
        </View>
        {help ? <Says pose={refused || isError ? "oops" : "think"} text={help} /> : !here && target ? <Says pose="search" busy text="Looking for you. Your phone may ask if that's all right." /> : null}
        {reachable && online && <Segments options={modes} value={mode} onPick={setPicked} />}
        <View style={{ gap: 8 }}>
          {refused && !here ? <Btn label="Turn on location" onPress={() => void followMe()} /> : <Btn disabled={!near || arrive.isPending} label={arrive.isPending ? "Checking" : "Check in"} onPress={press}><Xp n={worthOf(quest.type, stop)} /></Btn>}
          {hint ? <Quiet style={{ textAlign: "center" }}>{hint}</Quiet> : null}
        </View>
        <Err text={arrive.isError ? reason(arrive.error) : undefined} />
      </Card>
      {won && <Reward {...won} quest={quest} tripId={tripId} cityKey={data.trip.cityKey} onClose={onEnd} />}
    </>
  );
}
