import { Fragment, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { metres } from "../../convex/lib/geo";
import { away, dayText, go, isDone, reason, worthOf } from "../lib";
import { Panel } from "../Panel";
import { PlaceBody, PlaceHead } from "../Place";
import { useSession } from "../session";
import type { TabProps, TripData } from "../Trip";
import { Icon, Photo, Ring, Says, Tile, Xp, useToast } from "../ui";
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
  const [low, setLow] = useState<"peek" | "half" | "full">("half");
  const quests = inOrder(data);
  const main = quests.filter((q) => q.type === "main");
  const side = quests.filter((q) => q.type === "side");
  const next = quests.find((q) => !mine(q));
  const open = quests.find((q) => q._id === picked);
  const day = (open?.type === "main" ? open : main.find((q) => !mine(q)))?.day ?? main[0]?.day;
  // The day's stops, joined along real streets.
  const { data: route } = useDay(spots(main.filter((q) => q.day === day).map((q) => q.stop)));
  const line = route?.line;
  const [editing, setEditing] = useState(false);

  const pick = (id: string) => {
    setPicked(id as Id<"quests">);
    setLow("half");
  };
  const pins = pinsOf(quests);
  const crew = useCrew(data.members.length > 1 ? tripId : undefined);
  useScene({ place: placeOf(data), pins, selected: picked, onPick: pick, line, crew: crew.others }, [crew.others.map((c) => `${c.id}${c.lat}${c.lng}`).join(), pinsKey(pins), picked, line, data.city.lat]);

  const gone = { onError: (e: unknown) => toast({ text: reason(e) }) };
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest), onSuccess: () => { setPicked(undefined); toast({ text: "Removed from the trip" }); }, ...gone });
  const removePhoto = useMutation({ mutationFn: useConvexMutation(api.checkins.removePhoto), ...gone });
  const gap = (q: Stop) => (here ? metres(here, q.stop) : Infinity);
  const start = (q: Stop) => go(`/trip/${tripId}?go=${q._id}`);
  const done = quests.filter(mine).length;

  if (open) {
    const visit = mine(open);
    return (
      <Panel key="stop" label={open.stop.name} snap={low} onSnap={setLow} peek={172} scrollKey={open._id} head={<PlaceHead place={open.stop} gap={gap(open)} main={open.type === "main"} onClose={() => setPicked(undefined)} />}>
        <PlaceBody place={open.stop} canAsk={data.city.researched}>
          {visit && isDone(visit, open.stop) ? (
            <p className="pill mint" style={{ justifySelf: "start", minHeight: 44, fontSize: 16 }}><Icon name="check" /> You were {visit.method === "verified" ? "here" : "in the city"}, {visit.points} XP</p>
          ) : (
            <button className="btn full" onClick={() => start(open)}>{visit ? "Go there for more" : "Start quest"} <Xp n={worthOf(open.type, open.stop) - (visit?.points ?? 0)} /></button>
          )}
          {open.checkins.length > 0 && (
            <ul className="rows">
              {open.checkins.map((c) => (
                <li key={c.id}>
                  {c.photo ? <span className="tile" style={{ width: 64, height: 64 }}><img src={c.photo} alt={`Taken by ${c.name}`} /></span> : <span className="face">{c.name.slice(0, 1).toUpperCase()}</span>}
                  <span className="grow"><span className="mid">{c.name}</span><br /><span className="small quiet">{c.method === "verified" ? "Was here" : "Was in the city"}</span></span>
                  {c.yours && c.photo && <button className="link" onClick={() => removePhoto.mutate({ ...session.auth, tripId, checkinId: c.id })}>Delete photo</button>}
                </li>
              ))}
            </ul>
          )}
        </PlaceBody>
        {open.checkins.length === 0 && <button className="link" style={{ marginTop: 14, color: "var(--red)" }} onClick={() => remove.mutate({ ...session.auth, tripId, questId: open._id })}>Remove from trip</button>}
      </Panel>
    );
  }

  if (!quests.length)
    return frame(
      <div className="stack">
        <Says pose="think">No quests yet. Pick places on the map, or let me plan your days.</Says>
        <button className="btn full" onClick={() => go(`/explore?city=${encodeURIComponent(data.trip.cityKey)}`)}>Find side quests</button>
      </div>,
      { peek: 300 },
    );

  if (editing) return frame(<Edit data={data} tripId={tripId} onDone={() => { setEditing(false); setSnap("half"); }} />, { key: "edit" });

  const number = (q: Stop) => main.indexOf(q) + 1;
  const list = (items: Stop[], leg?: (id: string) => ReactNode) => (
    <ul className="rows questlist">
      {items.map((q) => (
        <Fragment key={q._id}>
        <li>
          <button className="open" onClick={() => { pick(q._id); setSnap("peek"); }}>
            {q.type === "main" && <span className={`num ${mine(q) ? "done" : ""}`}>{mine(q) ? <Icon name="check" /> : number(q)}</span>}
            <Tile kind={q.stop.kind} photo={q.stop.photo} />
            <span className="grow"><h3 className="clip">{q.stop.name}</h3><span className="small quiet">{Number.isFinite(gap(q)) ? `${away(gap(q))} away` : q.checkins.length ? `${q.checkins.length} checked in` : ""}</span></span>
            {mine(q) ? q.type === "side" && <span className="num done"><Icon name="check" /></span> : <Xp n={worthOf(q.type, q.stop)} />}
          </button>
        </li>
        {leg?.(q.stop.externalId)}
        </Fragment>
      ))}
    </ul>
  );
  const days = [...new Set(main.map((q) => q.day))];

  return frame(
    <div className="stack" style={{ gap: 22 }}>
      {next ? (
        <section className="card dark row" style={{ padding: 10, gap: 14, borderRadius: 24 }} aria-label="Next quest">
          <span style={{ width: 84, height: 84, borderRadius: 18, overflow: "hidden", flex: "none" }}><Photo photo={next.stop.photo} kind={next.stop.kind} eager /></span>
          <button className="grow stack" style={{ gap: 4 }} onClick={() => pick(next._id)}>
            <span className="small" style={{ opacity: 0.85 }}>{done ? "Next" : "First"} {next.type === "main" ? "main quest" : "side quest"}</span>
            <span className="mid clip" style={{ fontSize: 18 }}>{next.stop.name}</span>
            <Xp n={worthOf(next.type, next.stop)} />
          </button>
          <button className="btn small" style={{ marginRight: 6 }} onClick={() => start(next)}>Go</button>
        </section>
      ) : (
        <Says pose="cheer">
          <p>{data.trip.roam ? "All caught up! Shall we find another?" : "Every quest done. What a trip!"}</p>
          <button className="link" onClick={() => (data.trip.roam ? go(`/explore?city=${encodeURIComponent(data.trip.cityKey)}`) : go(`/trip/${tripId}?tab=story`, true))}>{data.trip.roam ? "Back to the map" : "See your story"}</button>
        </Says>
      )}
      <section className="row" style={{ gap: 16 }}>
        <Ring value={done / quests.length} size={78}><strong style={{ fontSize: 22 }}>{done}</strong></Ring>
        <div className="grow"><h2>{done} of {quests.length} done</h2><p className="quiet">{data.me.points} XP on this trip</p></div>
        {!data.trip.roam && <button className="btn small soft" onClick={() => { setEditing(true); setSnap("full"); }}>Edit days</button>}
      </section>
      {data.members.length > 1 && (
        <section className="card row" style={{ gap: 14 }}>
          <span className="grow"><h2 style={{ fontSize: 17 }}>{crew.on ? "Your crew can see you" : "Show your crew where you are"}</h2><span className="small quiet">{crew.others.length ? `${crew.others.map((c) => c.name).join(", ")} ${crew.others.length === 1 ? "is" : "are"} on the map. ` : ""}{crew.on ? "It ends by itself within 2 hours." : "Only this trip, for up to 2 hours."}</span></span>
          <button className={`btn small ${crew.on ? "white" : "dark"}`} onClick={crew.on ? crew.stop : crew.start}>{crew.on ? "Stop" : "Share"}</button>
        </section>
      )}
      {days.map((d) => (
        <Travel key={d} stops={main.filter((q) => q.day === d).map((q) => q.stop)} show>
          {(leg, total) => (
            <section>
              <div className="section-head"><h2>{dayText(data.trip.startDate, d)}</h2>{total && <span className="small quiet">{total}</span>}</div>
              {list(main.filter((q) => q.day === d), leg)}
            </section>
          )}
        </Travel>
      ))}
      {side.length > 0 && (
        <section>
          <div className="section-head"><h2>Side quests</h2><span className="small quiet">Take them or skip them</span></div>
          {list(side)}
        </section>
      )}
      {data.trip.roam && data.me.role === "organiser" && <button className="btn soft full" onClick={pickDates}><Icon name="trips" /> Turn this into a planned trip</button>}
    </div>,
    { peek: 262 },
  );
}
