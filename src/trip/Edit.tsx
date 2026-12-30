import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import { daysOf, nudge } from "../../convex/lib/planner";
import { away, dayText, go, reason } from "../lib";
import { useSession } from "../session";
import type { TabProps, TripData } from "../Trip";
import { Round, Sheet, Tile, useToast } from "../ui";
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
    return <Round icon={by < 0 ? "up" : "down"} label={`Move ${q.stop.name} ${by < 0 ? "earlier" : "later"}`} tone="soft" disabled={!to || arrange.isPending} onClick={() => to && put(q, to.day, to.at)} />;
  };
  const more = (q: Stop) => <Round icon="more" label={`Change ${q.stop.name}`} tone="soft" onClick={() => setChosen(q._id)} />;
  const open = quests.find((q) => q._id === chosen);

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="row apart">
        <div><h2>Edit your days</h2><p className="small quiet">Everyone on the trip sees changes at once.</p></div>
        <button className="btn small" onClick={onDone}>Done</button>
      </div>
      {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
        <section key={d}>
          <div className="section-head"><h2>{dayText(data.trip.startDate, d)}</h2></div>
          <ul className="rows">
            {main.filter((q) => q.day === d).map((q) => (
              <li key={q._id} style={{ gap: 8 }}><Tile kind={q.stop.kind} photo={q.stop.photo} size={42} /><h3 className="grow">{q.stop.name}</h3>{step(q, -1)}{step(q, 1)}{more(q)}</li>
            ))}
            {!main.some((q) => q.day === d) && <li className="quiet">A free day. Move something here, or keep it free.</li>}
          </ul>
        </section>
      ))}
      {side.length > 0 && (
        <section>
          <div className="section-head"><h2>Side quests</h2><span className="small quiet">On no day yet</span></div>
          <ul className="rows">{side.map((q) => <li key={q._id} style={{ gap: 8 }}><Tile kind={q.stop.kind} photo={q.stop.photo} size={42} /><h3 className="grow">{q.stop.name}</h3>{more(q)}</li>)}</ul>
        </section>
      )}
      <button className="btn soft full" onClick={() => go(`/explore?city=${encodeURIComponent(data.trip.cityKey)}`)}>Find more places</button>
      <Sheet open={Boolean(open)} onClose={() => setChosen(undefined)} title={open?.stop.name ?? ""}>
        {open && <Change key={open._id} q={open} data={data} tripId={tripId} days={days} onClose={() => setChosen(undefined)} onDay={(d) => { put(open, d, main.filter((q) => q.day === d).length); setChosen(undefined); }} />}
      </Sheet>
    </div>
  );
}

function Change({ q, data, tripId, days, onClose, onDay }: Pick<TabProps, "data" | "tripId"> & { q: Stop; days: number; onClose: () => void; onDay: (d: number) => void }) {
  const session = useSession();
  const toast = useToast();
  const visited = q.checkins.length > 0;
  const { data: others } = useQuery(convexQuery(api.trips.similar, visited || q.stop.kind === "event" ? "skip" : { ...session.auth, tripId, questId: q._id }));
  const done = (text: string) => ({ onSuccess: () => { toast({ text }); onClose(); }, onError: (e: unknown) => toast({ text: reason(e) }) });
  const swap = useMutation({ mutationFn: useConvexMutation(api.trips.swap), ...done("Swapped") });
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest), ...done("Removed from the trip") });
  const elsewhere = Array.from({ length: days }, (_, i) => i + 1).filter((d) => q.type === "side" || d !== q.day);
  return (
    <>
      {elsewhere.length > 0 && (
        <section className="stack">
          <h3>{q.type === "side" ? "Put it on a day" : "Move to another day"}</h3>
          <div className="row wrap">{elsewhere.map((d) => <button key={d} className="btn small soft" onClick={() => onDay(d)}>{dayText(data.trip.startDate, d)}</button>)}</div>
        </section>
      )}
      {others && others.length > 0 && (
        <section className="stack">
          <h3>Swap for something similar</h3>
          <ul className="rows">
            {others.map((p) => (
              <li key={p.externalId}>
                <Tile kind={p.kind} photo={p.photo} />
                <span className="grow"><h3>{p.name}</h3>{p.gap !== undefined && <span className="small quiet">{away(p.gap)} from there</span>}</span>
                <button className="btn small soft" aria-label={`Swap for ${p.name}`} disabled={swap.isPending} onClick={() => swap.mutate({ ...session.auth, tripId, questId: q._id, externalId: p.externalId })}>Swap</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {visited ? <p className="quiet">Someone has checked in here, so it stays on the trip.</p> : <button className="btn danger full" disabled={remove.isPending} onClick={() => remove.mutate({ ...session.auth, tripId, questId: q._id })}>Remove from trip</button>}
    </>
  );
}
