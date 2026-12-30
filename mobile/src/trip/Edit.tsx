import { useState } from "react";
import { View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../../convex/_generated/api";
import { daysOf, nudge } from "../../../convex/lib/planner";
import { away, dayText, reason } from "../../../shared/play";
import { go } from "../router";
import { useSession } from "../session";
import { s } from "../theme";
import type { TabProps, TripData } from "../Trip";
import { Btn, H2, Quiet, Round, Sheet, T, Tile, useToast } from "../ui";
import { inOrder } from "./scene";

type Stop = TripData["quests"][number];

/** The whole trip as a list to rearrange: earlier, later, another day, something else instead, or gone. */
export default function Edit({ data, tripId, onDone }: Pick<TabProps, "data" | "tripId"> & { onDone: () => void }) {
  const session = useSession();
  const toast = useToast();
  const [chosen, setChosen] = useState<Stop["_id"]>();
  const arrange = useMutation({ mutationFn: useConvexMutation(api.trips.arrange), onError: (e) => toast({ text: reason(e) }) });
  const quests = inOrder(data);
  const main = quests.filter((q) => q.type === "main");
  const side = quests.filter((q) => q.type === "side");
  const order = main.map((q) => ({ id: q._id as string, day: q.day }));
  const days = Math.max(daysOf(data.trip.startDate, data.trip.endDate), ...main.map((q) => q.day));
  const put = (q: Stop, day: number, at: number) => arrange.mutate({ ...session.auth, tripId, questId: q._id, day, at });
  const step = (q: Stop, by: -1 | 1) => {
    const to = nudge(order, q._id, by, days);
    return <Round icon={by < 0 ? "up" : "down"} label={`Move ${q.stop.name} ${by < 0 ? "earlier" : "later"}`} disabled={!to || arrange.isPending} onPress={() => to && put(q, to.day, to.at)} />;
  };
  const row = (q: Stop, steps: boolean) => (
    <View key={q._id} style={[s.row, { gap: 8, minHeight: 50 }]}>
      <Tile kind={q.stop.kind} photo={q.stop.photo} size={42} />
      <T w={700} style={s.grow} numberOfLines={2}>{q.stop.name}</T>
      {steps && step(q, -1)}
      {steps && step(q, 1)}
      <Round icon="more" label={`Change ${q.stop.name}`} onPress={() => setChosen(q._id)} />
    </View>
  );
  const open = quests.find((q) => q._id === chosen);
  return (
    <View style={{ gap: 22 }}>
      <View style={[s.row, s.apart]}><View style={s.grow}><H2>Edit your days</H2><Quiet>Everyone on the trip sees changes at once.</Quiet></View><Btn small label="Done" onPress={onDone} /></View>
      {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
        <View key={d} style={{ gap: 8 }}>
          <H2>{dayText(data.trip.startDate, d)}</H2>
          {main.filter((q) => q.day === d).map((q) => row(q, true))}
          {!main.some((q) => q.day === d) && <Quiet size={15}>A free day. Move something here, or keep it free.</Quiet>}
        </View>
      ))}
      {side.length > 0 && <View style={{ gap: 8 }}><View style={[s.row, s.apart]}><H2>Side quests</H2><Quiet>On no day yet</Quiet></View>{side.map((q) => row(q, false))}</View>}
      <Btn tone="soft" label="Find more places" onPress={() => go(`/city/${encodeURIComponent(data.trip.cityKey)}`)} />
      <Sheet open={Boolean(open)} onClose={() => setChosen(undefined)} title={open?.stop.name ?? ""}>
        {open && <Change key={open._id} q={open} data={data} tripId={tripId} days={days} onClose={() => setChosen(undefined)} onDay={(d) => { put(open, d, main.filter((q) => q.day === d).length); setChosen(undefined); }} />}
      </Sheet>
    </View>
  );
}

function Change({ q, data, tripId, days, onClose, onDay }: Pick<TabProps, "data" | "tripId"> & { q: Stop; days: number; onClose: () => void; onDay: (d: number) => void }) {
  const session = useSession();
  const toast = useToast();
  const visited = q.checkins.length > 0;
  const { data: others } = useQuery(convexQuery(api.trips.similar, visited || q.stop.kind === "event" ? "skip" : { ...session.auth, tripId, questId: q._id }));
  const done = (text: string) => ({ onSuccess: () => { onClose(); toast({ text }); }, onError: (e: unknown) => { onClose(); toast({ text: reason(e) }); } });
  const swap = useMutation({ mutationFn: useConvexMutation(api.trips.swap), ...done("Swapped") });
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest), ...done("Removed from the trip") });
  const elsewhere = Array.from({ length: days }, (_, i) => i + 1).filter((d) => q.type === "side" || d !== q.day);
  return (
    <>
      {elsewhere.length > 0 && (
        <View style={{ gap: 12 }}>
          <T w={700} size={17}>{q.type === "side" ? "Put it on a day" : "Move to another day"}</T>
          <View style={[s.row, s.wrap]}>{elsewhere.map((d) => <Btn key={d} small tone="soft" label={dayText(data.trip.startDate, d)} onPress={() => onDay(d)} />)}</View>
        </View>
      )}
      {others && others.length > 0 && (
        <View style={{ gap: 10 }}>
          <T w={700} size={17}>Swap for something similar</T>
          {others.map((p) => (
            <View key={p.externalId} style={[s.row, { gap: 12, minHeight: 52 }]}>
              <Tile kind={p.kind} photo={p.photo} />
              <View style={s.grow}><T w={700} numberOfLines={2}>{p.name}</T>{p.gap !== undefined && <Quiet>{away(p.gap)} from there</Quiet>}</View>
              <Btn small tone="soft" label="Swap" accessibilityLabel={`Swap for ${p.name}`} disabled={swap.isPending} onPress={() => swap.mutate({ ...session.auth, tripId, questId: q._id, externalId: p.externalId })} />
            </View>
          ))}
        </View>
      )}
      {visited ? <Quiet size={15}>Someone has checked in here, so it stays on the trip.</Quiet> : <Btn tone="danger" label="Remove from trip" disabled={remove.isPending} onPress={() => remove.mutate({ ...session.auth, tripId, questId: q._id })} />}
    </>
  );
}
