import { lazy, Suspense, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { metres } from "../../convex/lib/geo";
import { useGuide } from "../Guide";
import { away, dayText, go, locate, rankOf, reason, siteOf, upload, type Position } from "../lib";
import { useSession } from "../session";
import type { TabProps, TripData } from "../Trip";
import { Credit, Icon, Photo, Ring, Tile, useToast } from "../ui";

const RouteMap = lazy(() => import("./RouteMap"));
type Stop = TripData["quests"][number];
const worth = { main: 100, side: 40 };
const mine = (q: Stop) => q.checkins.find((c) => c.yours);

export default function Quest({ data, tripId }: TabProps) {
  const session = useSession();
  const [picked, setPicked] = useState<Id<"quests">>();
  const [you, setYou] = useState<Position | null>(null);
  const card = useRef<HTMLDivElement>(null);

  // Main quest first, then side quests, each in day order.
  const quests = [...data.quests].sort((a, b) => a.type.localeCompare(b.type) || a.day - b.day || a.order - b.order);
  const current = quests.find((q) => q._id === picked) ?? quests.find((q) => !mine(q)) ?? quests[0];
  const done = quests.filter(mine).length;
  const rank = rankOf(session.points);

  if (!current)
    return (
      <div className="card stack">
        <h2>No stops yet</h2>
        <p className="quiet">Lock in a plan, or add places yourself, and they become your quest.</p>
        <button className="btn" style={{ justifySelf: "start" }} onClick={() => go(`/explore?city=${encodeURIComponent(data.trip.cityKey)}`)}>Add places</button>
      </div>
    );

  const choose = (id: Id<"quests">) => {
    setPicked(id);
    // On a phone the card sits above the list, so bring it into view.
    if (innerWidth < 900) card.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const main = quests.filter((q) => q.type === "main");
  const side = quests.filter((q) => q.type === "side");
  const days = [...new Set(main.map((q) => q.day))];

  return (
    <div className="two">
      <div className="stack pinned now" ref={card}>
        <Current key={current._id} quest={current} data={data} tripId={tripId} you={you} onPosition={setYou} onDone={() => setPicked(current._id)} />
      </div>
      <div className="stack" style={{ gap: 22 }}>
        <section className="card row" style={{ gap: 18 }}>
          <Ring value={done / quests.length} size={92}><strong>{done}</strong><span className="small quiet">of {quests.length}</span></Ring>
          <div className="grow">
            <h2>{done === quests.length ? "Quest complete" : `${data.me.points} points`}</h2>
            <p className="quiet">{rank.name}{rank.next ? `. ${rank.next.left} to ${rank.next.name}` : ""}</p>
          </div>
        </section>
        <Suspense fallback={<div className="waiting map" />}>
          <RouteMap quests={quests} you={you} selected={current._id} onSelect={choose} onYou={setYou} />
        </Suspense>
        {days.map((d) => (
          <section key={d}>
            <div className="section-head"><h2>{dayText(data.trip.startDate, d)}</h2></div>
            <List quests={main.filter((q) => q.day === d)} number={(q) => main.indexOf(q) + 1} current={current._id} you={you} onPick={choose} />
          </section>
        ))}
        {side.length > 0 && (
          <section>
            <div className="section-head"><h2>Side quests</h2><span className="small quiet">Take them or skip them</span></div>
            <List quests={side} current={current._id} you={you} onPick={choose} />
          </section>
        )}
      </div>
    </div>
  );
}

function List({ quests, number, current, you, onPick }: { quests: Stop[]; number?: (q: Stop) => number; current: string; you: Position | null; onPick: (id: Id<"quests">) => void }) {
  return (
    <ul className="rows questlist">
      {quests.map((q) => {
        const visit = mine(q);
        const gap = you ? metres(you, q.stop) : Infinity;
        return (
          <li key={q._id}>
            <button className="open" onClick={() => onPick(q._id)} aria-pressed={q._id === current}>
              {number && <span className={`tile num ${visit ? "done" : ""}`}>{visit ? <Icon name="check" /> : number(q)}</span>}
              <Tile kind={q.stop.kind} photo={q.stop.photo} />
              <span className="grow">
                <h3>{q.stop.name}</h3>
                <span className="small quiet">{visit ? (visit.method === "verified" ? "Verified here" : "Visited") : Number.isFinite(gap) ? `${away(gap)} away` : `${worth[q.type]} points`}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Current({ quest, data, tripId, you, onPosition, onDone }: { quest: Stop; data: TripData; tripId: Id<"trips">; you: Position | null; onPosition: (p: Position | null) => void; onDone: () => void }) {
  const session = useSession();
  const guide = useGuide();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [won, setWon] = useState<{ gained: number; verified: boolean } | null>(null);
  const { stop } = quest;
  const visit = mine(quest);
  const gap = you ? metres(you, stop) : Infinity;

  const uploadUrl = useConvexMutation(api.checkins.uploadUrl);
  const checkIn = useConvexMutation(api.checkins.checkIn);
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest), onSuccess: () => toast({ text: "Removed from the trip" }), onError: (e) => toast({ text: reason(e) }) });
  const removePhoto = useMutation({ mutationFn: useConvexMutation(api.checkins.removePhoto) });
  const arrive = useMutation({
    mutationFn: async () => {
      const at = await locate();
      onPosition(at);
      const photoId = file ? await upload(await uploadUrl({ ...session.auth, tripId }), file) : undefined;
      return await checkIn({ ...session.auth, tripId, questId: quest._id, ...(at ?? {}), photoId: photoId as Id<"_storage"> | undefined });
    },
    onSuccess: ({ method, gained }) => {
      setFile(null);
      setWon({ gained, verified: method === "verified" });
      onDone();
      if (gained) navigator.vibrate?.(method === "verified" ? [30, 60, 30] : 20);
    },
  });

  return (
    <section className="card stack" style={{ padding: 10, gap: 16 }} aria-label="Current stop">
      <div className="photo on-photo" style={{ aspectRatio: stop.photo ? "4 / 3" : "2 / 1", padding: 14, display: "flex", flexDirection: "column", justifyContent: "space-between", borderRadius: 16 }}>
        <Photo photo={stop.photo} big />
        <div className="row apart">
          <span className={`pill ${quest.type === "main" ? "sun" : "glass"}`}>{quest.type === "main" ? "Main quest" : "Side quest"}</span>
          {Number.isFinite(gap) && <span className="pill glass"><Icon name="pin" /> {away(gap)}</span>}
        </div>
        <div>
          <h2 style={{ fontSize: 27 }}>{stop.name}</h2>
          <p className="small row wrap" style={{ gap: 10, marginTop: 4 }}><span>{dayText(data.trip.startDate, quest.day)}</span> <Credit photo={stop.photo} /></p>
        </div>
      </div>

      <div className="stack" style={{ padding: "0 8px 8px", gap: 16 }}>
        <AnimatePresence>
          {won && won.gained > 0 && (
            <motion.div className="reward" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }} role="status">
              <span className="mid">{won.verified ? "Verified here" : "Marked visited"}</span>
              <strong>+{won.gained} points</strong>
            </motion.div>
          )}
        </AnimatePresence>
        {won && won.gained === 0 && <p className="card flat" role="status">Already counted. You earn more by checking in within 150 metres.</p>}

        {stop.quote && stop.url && (
          <div className="quote">
            <blockquote>“{stop.quote}”</blockquote>
            <a className="row small" style={{ gap: 6 }} href={stop.url} target="_blank" rel="noreferrer"><Icon name="link" /> {siteOf(stop.url)}</a>
          </div>
        )}

        {visit?.method !== "verified" && (
          <div className="stack" style={{ gap: 10 }}>
            <button className="btn full" disabled={arrive.isPending} onClick={() => arrive.mutate()}>{arrive.isPending ? "Checking where you are" : visit ? "I'm here now" : "Check in"}</button>
            <p className="small quiet">{stop.lat === undefined ? "We have no map position for this place, so it counts as visited." : `${worth[quest.type]} points within 150 metres. Fewer from further away.`}</p>
          </div>
        )}
        {arrive.isError && <p className="error" role="alert">{reason(arrive.error)}</p>}

        <div className="row wrap">
          {stop.lat !== undefined && <a className="btn small soft" style={{ textDecoration: "none" }} href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}`} target="_blank" rel="noreferrer"><Icon name="route" /> Directions</a>}
          {data.city.researched && <button className="btn small soft" onClick={() => guide.open(`What should I know about ${stop.name}?`)}><Icon name="mic" /> Ask</button>}
          {visit?.method !== "verified" && (
            <label className="btn small soft" style={{ cursor: "pointer", maxWidth: "100%" }}>
              <Icon name="camera" /> <span className="clip">{file ? file.name : "Add photo"}</span>
              <input className="sr" type="file" accept="image/*" capture="environment" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          )}
        </div>

        {quest.checkins.length > 0 && (
          <ul className="stack" style={{ gap: 12 }}>
            {quest.checkins.map((c) => (
              <li key={c.id} className="row">
                {c.photo ? <span className="tile" style={{ width: 64, height: 64 }}><img src={c.photo} alt={`Taken by ${c.name}`} /></span> : <span className="face">{c.name.slice(0, 1).toUpperCase()}</span>}
                <span className="grow"><span className="mid">{c.name}</span><br /><span className="small quiet">{c.method === "verified" ? "Was here" : "Marked it visited"}</span></span>
                {c.yours && c.photo && <button className="link" onClick={() => removePhoto.mutate({ ...session.auth, tripId, checkinId: c.id })}>Delete photo</button>}
              </li>
            ))}
          </ul>
        )}
        {quest.checkins.length === 0 && <button className="link" style={{ justifySelf: "start" }} onClick={() => remove.mutate({ ...session.auth, tripId, questId: quest._id })}>Remove from trip</button>}
      </div>
    </section>
  );
}
