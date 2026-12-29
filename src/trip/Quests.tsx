import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { metres } from "../../convex/lib/geo";
import Guide from "../Guide";
import { go, locate, reason, upload, type Position } from "../lib";
import { useSession } from "../session";
import type { TabProps, TripData } from "../Trip";
import { Icon } from "../ui";
import RouteMap from "./RouteMap";

const away = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

export default function Quests({ data, tripId }: TabProps) {
  const session = useSession();
  // Main quest first, then side quests, each in day order.
  const quests = [...data.quests].sort((a, b) => a.type.localeCompare(b.type) || a.day - b.day || a.order - b.order);
  const [picked, setPicked] = useState<string>();
  const [you, setYou] = useState<Position | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [result, setResult] = useState({ questId: "", text: "" });
  const city = useQuery(convexQuery(api.cities.get, { key: data.trip.cityKey }));

  const mine = (q: TripData["quests"][number]) => q.checkins.find((c) => c.yours);
  const current = quests.find((q) => q._id === picked) ?? quests.find((q) => !mine(q)) ?? quests[0];
  const done = data.quests.filter(mine).length;

  const uploadUrl = useConvexMutation(api.checkins.uploadUrl);
  const checkIn = useConvexMutation(api.checkins.checkIn);
  const removeQuest = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest) });
  const removePhoto = useMutation({ mutationFn: useConvexMutation(api.checkins.removePhoto) });
  const arrive = useMutation({
    mutationFn: async (questId: Id<"quests">) => {
      const position = await locate();
      setYou(position);
      const photoId = photo ? await upload(await uploadUrl({ ...session.auth, tripId }), photo) : undefined;
      return await checkIn({ ...session.auth, tripId, questId, ...(position ?? {}), photoId: photoId as Id<"_storage"> | undefined });
    },
    onSuccess: ({ method, gained }, questId) => {
      setPhoto(null);
      setPicked(questId);
      const label = method === "verified" ? "Verified here" : "Marked visited";
      setResult({ questId, text: gained ? `${label} · +${gained} points` : `${label}. No new points.` });
    },
  });

  if (!current)
    return (
      <div className="glass empty">
        <h2>No quests yet</h2>
        <p className="muted">Lock in a plan, or add places yourself.</p>
        <button className="btn" onClick={() => go(`/explore?city=${encodeURIComponent(data.trip.cityKey)}`)}>Add places</button>
      </div>
    );

  const visit = mine(current);
  const gap = you ? metres(you, current.stop) : Infinity;

  return (
    <>
      <div className="row between">
        <p className="muted">{done} of {data.quests.length} done · {data.me.points} points</p>
        <button className="btn soft" onClick={async () => setYou(await locate())}>Where am I?</button>
      </div>
      <div className="bar"><motion.i initial={{ width: 0 }} animate={{ width: `${(done / data.quests.length) * 100}%` }} /></div>
      <div className="questgrid">
        <div className="map-area">
          <RouteMap quests={quests} you={you} selected={current._id} onSelect={setPicked} />
        </div>
        <div className="stack-col detail-area">
          <AnimatePresence mode="wait">
            <motion.section key={current._id} className="glass" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
              <span className={`pill ${current.type === "main" ? "yellow" : "soft"}`}>{current.type === "main" ? "Main quest" : "Side quest"}</span>
              <h2>{current.stop.name}</h2>
              {current.stop.quote && <blockquote>“{current.stop.quote}”</blockquote>}
              <div className="row">
                {current.stop.url && <a className="small" href={current.stop.url} target="_blank" rel="noreferrer"><Icon name="link" /> {new URL(current.stop.url).hostname}</a>}
                {current.stop.lat !== undefined && (
                  <a className="small" href={`https://www.openstreetmap.org/?mlat=${current.stop.lat}&mlon=${current.stop.lng}#map=17/${current.stop.lat}/${current.stop.lng}`} target="_blank" rel="noreferrer"><Icon name="pin" /> Open in maps</a>
                )}
                {gap !== Infinity && <span className="small muted">{away(gap)} from you</span>}
              </div>
              {visit?.method !== "verified" && (
                <>
                  <label className="filepick"><Icon name="camera" /> {photo ? photo.name : "Add a photo (optional)"}
                    <input type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
                  </label>
                  <motion.button whileTap={{ scale: 0.97 }} className="btn wide" disabled={arrive.isPending} onClick={() => arrive.mutate(current._id)}>
                    {arrive.isPending ? "Checking in…" : visit ? "I'm here now" : "Check in"}
                  </motion.button>
                  <p className="muted small">Within 150 m counts as "verified here". Elsewhere it is marked visited for fewer points.</p>
                </>
              )}
              {result.questId === current._id && <motion.p className="celebrate" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} aria-live="polite">{result.text}</motion.p>}
              {(arrive.isError || removeQuest.isError) && <p className="error">{reason(arrive.error ?? removeQuest.error)}</p>}
              {current.checkins.length > 0 && (
                <ul className="people">
                  {current.checkins.map((c) => (
                    <li key={c.id}>
                      {c.photo ? <img src={c.photo} alt={`Photo by ${c.name}`} /> : <span className="avatar">{c.name.slice(0, 1).toUpperCase()}</span>}
                      <div className="grow"><b>{c.name}</b><span className="muted small">{c.method === "verified" ? "Verified here" : "Marked visited"}</span></div>
                      {c.yours && c.photo && <button className="plain report" onClick={() => removePhoto.mutate({ ...session.auth, tripId, checkinId: c.id })}>Delete photo</button>}
                    </li>
                  ))}
                </ul>
              )}
              {current.checkins.length === 0 && <button className="plain report" onClick={() => removeQuest.mutate({ ...session.auth, tripId, questId: current._id })}>Remove from trip</button>}
            </motion.section>
          </AnimatePresence>
          <Guide cityKey={data.trip.cityKey} enabled={Boolean(city.data?.city.researched)} about={current.stop.name} />
        </div>
          <ul className="questlist list-area">
            {quests.map((q) => (
              <li key={q._id}>
                <button className={`glass quest ${q._id === current._id ? "on" : ""}`} onClick={() => { setPicked(q._id); }} aria-pressed={q._id === current._id}>
                  <span className={`dot ${q.stop.kind}`} />
                  <span className="grow">
                    <span className="muted small">Day {q.day} · {q.type === "main" ? "Main quest" : "Side quest"}</span>
                    <b>{q.stop.name}</b>
                  </span>
                  {mine(q) ? (
                    <span className="pill green">{mine(q)!.method === "verified" ? "Verified" : "Visited"}</span>
                  ) : (
                    <span className="pill soft">{q.type === "main" ? "100" : "40"} pts</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
      </div>
    </>
  );
}
