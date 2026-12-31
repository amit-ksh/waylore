import { Fragment, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useMutation } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { metres } from "../../../convex/lib/geo";
import { away, dayText, isDone, reason, worthOf } from "../../../shared/play";
import { Panel, type Snap } from "../Panel";
import { PlaceBody, PlaceHead } from "../Place";
import { go, useBack } from "../router";
import { useSession } from "../session";
import { c, s } from "../theme";
import { Done } from "../Today";
import type { TabProps, TripData } from "../Trip";
import { Btn, Face, H2, Icon, Link, Photo, Pill, Quiet, Ring, Says, T, Tile, Xp, useToast } from "../ui";
import { useCrew } from "../world/crew";
import { useHere } from "../world/location";
import { useDay } from "../world/route";
import { useScene } from "../world/scene";
import Edit from "./Edit";
import { inOrder, mine, pinsKey, pinsOf, placeOf } from "./scene";
import { Travel, spots } from "./Travel";

type Stop = TripData["quests"][number];

export default function Quest({ data, tripId, frame, setSnap, pickDates }: TabProps) {
  const session = useSession();
  const toast = useToast();
  const here = useHere();
  const [picked, setPicked] = useState<Id<"quests">>();
  const [low, setLow] = useState<Snap>("half");
  const [editing, setEditing] = useState(false);
  useBack(picked ? () => setPicked(undefined) : editing ? () => setEditing(false) : null);
  const quests = inOrder(data);
  const main = quests.filter((q) => q.type === "main");
  const side = quests.filter((q) => q.type === "side");
  const next = quests.find((q) => !mine(q));
  const open = quests.find((q) => q._id === picked);
  const day = (open?.type === "main" ? open : main.find((q) => !mine(q)))?.day ?? main[0]?.day;
  // The day's stops, joined along real streets.
  const { data: route } = useDay(spots(main.filter((q) => q.day === day).map((q) => q.stop)));
  const line = route?.line;
  const pick = (id: string) => {
    setPicked(id as Id<"quests">);
    setLow("half");
  };
  const pins = pinsOf(quests);
  const crew = useCrew(data.members.length > 1 ? tripId : undefined);
  useScene({ place: placeOf(data), pins, selected: picked, onPick: pick, line, crew: crew.others }, [crew.others.map((x) => `${x.id}${x.lat}${x.lng}`).join(), pinsKey(pins), picked, line, data.city.lat]);
  const gone = { onError: (e: unknown) => toast({ text: reason(e) }) };
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest), onSuccess: () => { setPicked(undefined); toast({ text: "Removed from the trip" }); }, ...gone });
  const removePhoto = useMutation({ mutationFn: useConvexMutation(api.checkins.removePhoto), ...gone });
  const gap = (q: Stop) => (here ? metres(here, q.stop) : Infinity);
  const start = (q: Stop) => go(`/trip/${tripId}?go=${q._id}`, true);
  const done = quests.filter(mine).length;

  if (open) {
    const visit = mine(open);
    return (
      <Panel key="stop" label={open.stop.name} snap={low} onSnap={setLow} peek={158} scrollKey={open._id} head={<PlaceHead place={open.stop} gap={gap(open)} main={open.type === "main"} onClose={() => setPicked(undefined)} />}>
        <PlaceBody place={open.stop} canAsk={data.city.researched}>
          {visit && isDone(visit, open.stop) ? <Pill label={`You were ${visit.method === "verified" ? "here" : "in the city"}, ${visit.points} XP`} icon="check" bg={c.mint} color={c.green} style={{ minHeight: 44 }} /> : <Btn label={visit ? "Go there for more" : "Start quest"} onPress={() => start(open)}><Xp n={worthOf(open.type, open.stop) - (visit?.points ?? 0)} /></Btn>}
          {open.checkins.map((x, i) => (
            <View key={x.id} style={[s.row, { gap: 12 }]}>
              {x.photo ? <Image source={{ uri: x.photo }} style={{ width: 64, height: 64, borderRadius: 16 }} accessibilityLabel={`Taken by ${x.name}`} /> : <Face name={x.name} i={i} />}
              <View style={s.grow}><T w={700}>{x.name}</T><Quiet>{x.method === "verified" ? "Was here" : "Was in the city"}</Quiet></View>
              {x.yours && x.photo && <Link label="Delete photo" onPress={() => removePhoto.mutate({ ...session.auth, tripId, checkinId: x.id })} />}
            </View>
          ))}
        </PlaceBody>
        {open.checkins.length === 0 && <View style={{ marginTop: 14, alignItems: "flex-start" }}><Link label="Remove from trip" color={c.red} onPress={() => remove.mutate({ ...session.auth, tripId, questId: open._id })} /></View>}
      </Panel>
    );
  }
  if (!quests.length) return frame(<View style={{ gap: 14 }}><Says pose="think" text="No quests yet. Pick places on the map, or let me plan your days." /><Btn label="Find side quests" onPress={() => go(`/city/${encodeURIComponent(data.trip.cityKey)}`)} /></View>, { peek: 290 });

  if (editing) return frame(<Edit data={data} tripId={tripId} onDone={() => { setEditing(false); setSnap("half"); }} />, { key: "edit" });

  const list = (items: Stop[], leg?: (id: string) => ReactNode) => items.map((q) => (
    <Fragment key={q._id}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${q.stop.name}${mine(q) ? ", done" : ""}`} onPress={() => { setSnap("peek"); pick(q._id); }} style={[s.row, { gap: 12, minHeight: 54 }]}>
      {q.type === "main" && (mine(q) ? <Done /> : <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.well, alignItems: "center", justifyContent: "center" }}><T w={700} size={14}>{main.indexOf(q) + 1}</T></View>)}
      <Tile kind={q.stop.kind} photo={q.stop.photo} />
      <View style={s.grow}><T w={700} numberOfLines={1}>{q.stop.name}</T>{Number.isFinite(gap(q)) ? <Quiet>{away(gap(q))} away</Quiet> : q.checkins.length ? <Quiet>{q.checkins.length} checked in</Quiet> : null}</View>
      {mine(q) ? q.type === "side" && <Done /> : <Xp n={worthOf(q.type, q.stop)} />}
    </Pressable>
    {leg?.(q.stop.externalId)}
    </Fragment>
  ));
  const days = [...new Set(main.map((q) => q.day))];
  return frame(
    <View style={{ gap: 22 }}>
      {next ? (
        <View style={[s.row, { padding: 10, gap: 12, borderRadius: 24, backgroundColor: c.ink }]}>
          <Photo photo={next.stop.photo} kind={next.stop.kind} style={{ width: 80, height: 80, borderRadius: 18 }} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Next quest: ${next.stop.name}`} style={[s.grow, { gap: 3 }]} onPress={() => pick(next._id)}><T size={14} color="#dfe5d6">{done ? "Next" : "First"} {next.type === "main" ? "main quest" : "side quest"}</T><T w={700} size={18} color="#fff" numberOfLines={1}>{next.stop.name}</T><Xp n={worthOf(next.type, next.stop)} color="#fff" /></Pressable>
          <Btn small label="Go" onPress={() => start(next)} style={{ marginRight: 4 }} />
        </View>
      ) : <Says pose="cheer" text={data.trip.roam ? "All caught up! Shall we find another?" : "Every quest done. What a trip!"}><Link label={data.trip.roam ? "Back to the map" : "See your story"} onPress={() => (data.trip.roam ? go(`/city/${encodeURIComponent(data.trip.cityKey)}`) : (setSnap("full"), go(`/trip/${tripId}?tab=story`, true)))} /></Says>}
      <View style={[s.row, { gap: 16 }]}><Ring value={done / quests.length} size={74}><T w={700} size={22} allowFontScaling={false}>{done}</T></Ring><View style={s.grow}><H2>{done} of {quests.length} done</H2><Quiet size={15}>{data.me.points} XP on this trip</Quiet></View>{!data.trip.roam && <Btn small tone="soft" label="Edit days" onPress={() => { setEditing(true); setSnap("full"); }} />}</View>
      {data.members.length > 1 && (
        <View style={[s.card, s.row, { gap: 12 }]}>
          <View style={s.grow}><T w={700}>{crew.on ? "Your crew can see you" : "Show your crew where you are"}</T><Quiet>{crew.others.length ? `${crew.others.map((x) => x.name).join(", ")} ${crew.others.length === 1 ? "is" : "are"} on the map. ` : ""}{crew.on ? "It ends by itself within 2 hours." : "Only this trip, for up to 2 hours."}</Quiet></View>
          <Btn small tone={crew.on ? "white" : "dark"} label={crew.on ? "Stop" : "Share"} onPress={crew.on ? crew.stop : crew.start} />
        </View>
      )}
      {days.map((d) => (
        <Travel key={d} indent={14} stops={main.filter((q) => q.day === d).map((q) => q.stop)} show>
          {(leg, total) => <View style={{ gap: 8 }}><View style={[s.row, s.apart]}><H2>{dayText(data.trip.startDate, d)}</H2><Quiet>{total}</Quiet></View>{list(main.filter((q) => q.day === d), leg)}</View>}
        </Travel>
      ))}
      {side.length > 0 && <View style={{ gap: 10 }}><View style={[s.row, s.apart]}><H2>Side quests</H2><Quiet>Take them or skip them</Quiet></View>{list(side)}</View>}
      {data.trip.roam && data.me.role === "organiser" && <Btn tone="soft" icon="trips" label="Turn this into a planned trip" onPress={pickDates} />}
    </View>,
    { peek: 250 },
  );
}
