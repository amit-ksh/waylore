import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { go } from "./App";
import { Icon, Logo } from "./ui";

const filters = ["all", "sight", "food", "activity", "event"] as const;
const labels = { all: "All", sight: "Sights", food: "Food", activity: "Activities", event: "Events" };

const reason = (e: unknown) => {
  const text = e instanceof Error ? e.message : String(e);
  return /Uncaught Error: ([^\n]+?)(?: at |$)/.exec(text)?.[1] ?? "That did not work. Try again.";
};

export default function Explore({ city }: { city: string }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");

  const request = useMutation({ mutationFn: useConvexMutation(api.cities.request) });
  const { mutate } = request;
  useEffect(() => {
    if (city) mutate({ name: city });
  }, [city, mutate]);

  const cityKey = city ? request.data : undefined;
  const { data } = useQuery(convexQuery(api.cities.get, cityKey ? { key: cityKey } : "skip"));
  const loading = Boolean(city) && !request.isError && data?.city.status !== "ready" && data?.city.status !== "error";

  // Web ideas first: they carry a quote.
  const places = [...(data?.places ?? [])]
    .filter((p) => filter === "all" || p.kind === filter)
    .sort((a, b) => Number(Boolean(b.url)) - Number(Boolean(a.url)));

  return (
    <div className="shell app">
      <header className="top">
        <button className="plain" onClick={() => go("/")} aria-label="Waylore home">
          <Logo />
        </button>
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
      </header>

      {!city && <div className="glass empty">Name a city to see what there is to do.</div>}
      {request.isError && <div className="glass empty error">{reason(request.error)}</div>}

      {city && !request.isError && (
        <div className="columns">
          <main>
            <div className="row between">
              <h1 className="city">{data?.city.name ?? city}</h1>
              {loading && <span className="pill yellow spin">Searching…</span>}
              {data?.city.status === "ready" && !data.city.researched && <span className="pill soft">Places only: web research is off</span>}
            </div>
            {data?.city.error && <div className="glass error">{data.city.error}</div>}
            <div className="row chips">
              {filters.map((f) => (
                <button key={f} className={`chip ${f === filter ? "on" : ""}`} onClick={() => setFilter(f)} aria-pressed={f === filter}>
                  {labels[f]}
                </button>
              ))}
            </div>
            <ul className="places">
              <AnimatePresence initial={false}>
                {places.map((p) => (
                  <motion.li key={p._id} layout className="glass" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    <span className={`dot ${p.kind}`} />
                    <div>
                      <span className="muted small">{labels[p.kind]}</span>
                      <h3>{p.name}</h3>
                      {p.quote && <blockquote>“{p.quote}”</blockquote>}
                      {p.url && (
                        <a className="small" href={p.url} target="_blank" rel="noreferrer">
                          <Icon name="link" /> {new URL(p.url).hostname} · searched {new Date(p.searchedAt).toLocaleDateString()}
                        </a>
                      )}
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            {!loading && data && places.length === 0 && <div className="glass empty">Nothing found in this group.</div>}
          </main>
          <Guide cityKey={cityKey} enabled={Boolean(data?.city.researched)} />
        </div>
      )}

      <nav className="dock fixed" aria-label="Main">
        <button onClick={() => go("/")} aria-label="Home"><Icon name="home" /></button>
        <button className="on" onClick={() => scrollTo({ top: 0, behavior: "smooth" })} aria-label="Explore"><Icon name="compass" /></button>
        <button onClick={() => document.getElementById("guide")?.scrollIntoView({ behavior: "smooth" })} aria-label="Ask the guide"><Icon name="mic" /></button>
      </nav>
    </div>
  );
}

function Guide({ cityKey, enabled }: { cityKey?: string; enabled: boolean }) {
  const [id, setId] = useState<Id<"answers">>();
  useEffect(() => setId(undefined), [cityKey]);

  const ask = useMutation({ mutationFn: useConvexMutation(api.guide.ask), onSuccess: setId });
  const report = useMutation({ mutationFn: useConvexMutation(api.guide.report) });
  const { data } = useQuery(convexQuery(api.guide.get, id ? { id } : "skip"));

  return (
    <aside className="glass guide" id="guide">
      <h2>Ask the guide</h2>
      {!enabled && <p className="muted">Available once web research for this city has started.</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const question = String(new FormData(e.currentTarget).get("q")).trim();
          if (cityKey && question) ask.mutate({ cityKey, question });
        }}
      >
        <input name="q" aria-label="Question" placeholder="When was Lalbagh Glass House built?" maxLength={200} disabled={!enabled} required />
        <button className="btn" disabled={!enabled || ask.isPending || data?.status === "pending"}>
          {data?.status === "pending" ? "Searching…" : "Ask"}
        </button>
      </form>
      {ask.isError && <p className="error">{reason(ask.error)}</p>}
      {data?.status === "answered" && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} aria-live="polite">
          <p>{data.answer}</p>
          <blockquote>“{data.quote}”</blockquote>
          <a className="small" href={data.url} target="_blank" rel="noreferrer">
            <Icon name="link" /> {data.url && new URL(data.url).hostname} · searched {new Date(data.searchedAt).toLocaleDateString()}
          </a>
          <button className="plain report" onClick={() => id && report.mutate({ id })}>Report wrong</button>
        </motion.div>
      )}
      {data?.status === "unknown" && <p aria-live="polite">I don't know. I couldn't find a page that says this.</p>}
      {data?.status === "error" && <p className="error">The search failed. Ask again.</p>}
    </aside>
  );
}
