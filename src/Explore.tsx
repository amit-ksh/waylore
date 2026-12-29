import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import Guide from "./Guide";
import { normalize } from "../convex/lib/rules";
import { go, isoDay, reason, shortDate } from "./lib";
import { useSession } from "./session";
import Shell from "./Shell";
import { Icon } from "./ui";

const filters = ["all", "sight", "food", "activity", "event"] as const;
export const labels = { all: "All", sight: "Sights", food: "Food", activity: "Activities", event: "Events" };

export default function Explore({ city }: { city: string }) {
  const session = useSession();
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [shown, setShown] = useState(12);
  useEffect(() => setShown(12), [city, filter]);
  const [dates, setDates] = useState({ start: isoDay(), end: isoDay(1) });

  const request = useMutation({ mutationFn: useConvexMutation(api.cities.request) });
  const { mutate } = request;
  useEffect(() => {
    if (city) mutate({ name: city });
  }, [city, mutate]);

  // If starting a search fails (say the daily limit), a city already stored still shows.
  const cityKey = city ? (request.data ?? (request.isError ? normalize(city) : undefined)) : undefined;
  const { data } = useQuery(convexQuery(api.cities.get, cityKey ? { key: cityKey } : "skip"));
  const failed = request.isError && !data;
  const loading = Boolean(city) && !failed && data?.city.status !== "ready" && data?.city.status !== "error";

  const mine = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip"));
  const tripId = mine.data?.find((t) => t.cityKey === cityKey)?._id;
  const trip = useQuery(convexQuery(api.trips.get, tripId ? { ...session.auth, tripId } : "skip"));

  const create = useMutation({ mutationFn: useConvexMutation(api.trips.create) });
  const addQuest = useConvexMutation(api.trips.addQuest);
  const heart = useMutation({ mutationFn: useConvexMutation(api.trips.heart) });
  // Adding the first place creates the trip, so there is no setup step.
  const add = useMutation({
    mutationFn: async (place: Doc<"places">) => {
      const id = tripId ?? (await create.mutateAsync({ ...session.auth, cityKey: cityKey!, startDate: dates.start, endDate: dates.end }));
      await addQuest({ ...session.auth, tripId: id as Id<"trips">, type: place.kind === "event" ? "side" : "main", externalId: place.externalId });
    },
  });

  const hearts = trip.data?.hearts ?? [];
  const added = new Set(trip.data?.quests.map((q) => q.stop.externalId));
  // Web ideas first: they carry a quote.
  const places = [...(data?.places ?? [])]
    .filter((p) => filter === "all" || p.kind === filter)
    .sort((a, b) => Number(Boolean(b.url)) - Number(Boolean(a.url)) || a.name.localeCompare(b.name));

  const search = (
    <form
      className="cityform slim"
      key={city}
      onSubmit={(e) => {
        e.preventDefault();
        const next = String(new FormData(e.currentTarget).get("city")).trim();
        if (next) go(`/explore?city=${encodeURIComponent(next)}`);
      }}
    >
      <Icon name="search" />
      <input name="city" aria-label="City" placeholder="Search a city" defaultValue={city} required />
      <button className="btn">Go</button>
    </form>
  );

  return (
    <Shell active="explore" header={search}>
      {!city && (
        <div className="glass empty">
          <h2>Where to?</h2>
          <p className="muted">Name a city to see what there is to do.</p>
        </div>
      )}
      {request.isError && <div className="glass empty error">{reason(request.error)}</div>}

      {city && !failed && (
        <div className="explore">
          <main>
            <div className="row between">
              <h1 className="city">{data?.city.name ?? city}</h1>
              {loading && <span className="pill yellow spin">Searching…</span>}
              {data?.city.status === "ready" && !data.city.researched && <span className="pill soft">Places only: web research is off</span>}
            </div>
            {data?.city.error && (
              <div className="glass error">
                {data.city.error} <button className="plain report" onClick={() => mutate({ name: city })}>Try again</button>
              </div>
            )}
            <div className="row chips">
              {filters.map((f) => (
                <button key={f} className={`chip ${f === filter ? "on" : ""}`} onClick={() => setFilter(f)} aria-pressed={f === filter}>
                  {labels[f]}
                </button>
              ))}
              {data?.city.researched && (
                <button className="chip phone-only" onClick={() => document.getElementById("guide")?.scrollIntoView({ behavior: "smooth" })}>Ask the guide ↓</button>
              )}
            </div>
            {(add.isError || heart.isError) && <p className="error">{reason(add.error ?? heart.error)}</p>}
            {loading && places.length === 0 && [0, 1, 2].map((i) => <div key={i} className="glass skeleton" />)}
            <ul className="places">
              <AnimatePresence initial={false}>
                {places.slice(0, shown).map((p) => {
                  const likes = hearts.filter((h) => h.externalId === p.externalId);
                  const liked = likes.some((h) => h.yours);
                  return (
                    <motion.li key={p._id} layout className="glass" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                      <span className={`dot ${p.kind}`} />
                      <div className="grow">
                        <span className="muted small">{labels[p.kind]}</span>
                        <h3>{p.name}</h3>
                        {p.quote && <blockquote>“{p.quote}”</blockquote>}
                        {p.url && (
                          <a className="small" href={p.url} target="_blank" rel="noreferrer">
                            <Icon name="link" /> {new URL(p.url).hostname} · searched {new Date(p.searchedAt).toLocaleDateString()}
                          </a>
                        )}
                        {session.ready && (
                          <div className="row actions">
                            <button className={`btn small-btn ${added.has(p.externalId) ? "soft" : ""}`} disabled={added.has(p.externalId) || add.isPending} onClick={() => add.mutate(p)}>
                              <Icon name={added.has(p.externalId) ? "check" : "plus"} /> {added.has(p.externalId) ? "Added" : "Add"}
                            </button>
                            {tripId && (
                              <motion.button whileTap={{ scale: 1.3 }} className={`heart ${liked ? "on" : ""}`} aria-pressed={liked} aria-label={`Heart ${p.name}`} onClick={() => heart.mutate({ ...session.auth, tripId, externalId: p.externalId })}>
                                <Icon name="heart" /> {likes.length}
                              </motion.button>
                            )}
                          </div>
                        )}
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            {places.length > shown && (
              <button className="btn soft wide more" onClick={() => setShown((n) => n + 12)}>Show more ({places.length - shown})</button>
            )}
            {!loading && data && places.length === 0 && <div className="glass empty">Nothing found in this group.</div>}
          </main>

            {data && data.city.status !== "error" && (
              <section className="glass trip-area">
                <h2>Your trip</h2>
                {!session.ready ? (
                  session.workos ? <button className="btn" onClick={session.signIn}>Sign in to plan</button> : <p className="muted">Getting things ready…</p>
                ) : trip.data ? (
                  <>
                    <p>{shortDate(trip.data.trip.startDate)} to {shortDate(trip.data.trip.endDate)} · {trip.data.quests.length} stops · {trip.data.members.length} in your crew</p>
                    <button className="btn" onClick={() => go(`/trip/${tripId}`)}>Open trip</button>
                  </>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const id = await create.mutateAsync({ ...session.auth, cityKey: cityKey!, startDate: dates.start, endDate: dates.end });
                      go(`/trip/${id}`);
                    }}
                  >
                    <div className="fields">
                      <label>From<input type="date" value={dates.start} min={isoDay()} required onChange={(e) => setDates((d) => ({ start: e.target.value, end: e.target.value > d.end ? e.target.value : d.end }))} /></label>
                      <label>To<input type="date" value={dates.end} min={dates.start} required onChange={(e) => setDates((d) => ({ ...d, end: e.target.value }))} /></label>
                    </div>
                    <button className="btn" disabled={create.isPending}>Plan with your crew</button>
                    {create.isError && <p className="error">{reason(create.error)}</p>}
                  </form>
                )}
              </section>
            )}
            <div className="guide-area">
              <Guide cityKey={cityKey} enabled={Boolean(data?.city.researched)} />
            </div>
        </div>
      )}
    </Shell>
  );
}
