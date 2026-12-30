import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { monthName, seasonOf } from "../shared/season";
import { siteOf } from "./lib";
import { Icon } from "./ui";

/** What a place is like in a month, and the whole year at a glance. Tapping a month goes there. */
export default function Season({ city, month, onMonth }: { city: { key: string; name: string }; month: number; onMonth: (m: number) => void }) {
  const { data } = useQuery(convexQuery(api.seasons.get, { cityKey: city.key }));
  const { mutate } = useMutation({ mutationFn: useConvexMutation(api.seasons.request) });
  useEffect(() => mutate({ cityKey: city.key }), [city.key, mutate]);
  if (data?.loading && !data.months) return <div className="waiting" style={{ height: 150 }} aria-label="Loading" />;
  if (!data?.months && !data?.notes.length) return null;
  const s = seasonOf(data, month);
  const most = Math.max(1, ...(data.months ?? []).map((m) => m.rainDays));

  return (
    <section className="card stack season" aria-label="When to go">
      <div>
        <h3 style={{ fontSize: 19 }}>{city.name} in {monthName(month)}</h3>
        {s.weather && <p className="small quiet" style={{ marginTop: 4 }}>{s.weather}</p>}
      </div>
      <div className="row wrap" style={{ gap: 7 }}>
        {s.sky && <span className={`pill ${s.wet ? "activity" : "white"}`}>{s.sky}</span>}
        {s.price && <span className={`pill ${s.good ? "mint" : "white"}`}>{s.price}</span>}
        {s.crowd && <span className="pill white">{s.crowd}</span>}
      </div>
      {data.months && (
        <div className="year" role="group" aria-label="Days with rain, by month">
          {data.months.map((m, i) => (
            <button key={i} type="button" aria-pressed={i + 1 === month} aria-label={`${monthName(i + 1)}, rain on about ${m.rainDays} days`} onClick={() => onMonth(i + 1)}>
              <i><u style={{ height: `${Math.max(6, (m.rainDays / most) * 100)}%` }} /></i>
              <span>{monthName(i + 1, "narrow")}</span>
            </button>
          ))}
        </div>
      )}
      {s.does.length > 0 && <p className="small"><span className="mid">Then:</span> {s.does.map((d) => d.name).join(", ")}</p>}
      {s.better.length > 0 && <p className="small quiet">{s.better.join(". ")}.</p>}
      {s.wet && <p className="small"><Icon name="check" /> Your plan will lean towards places with a roof.</p>}
      <details>
        <summary className="link">Where this comes from</summary>
        <div className="stack small" style={{ gap: 10, marginTop: 8 }}>
          {[...s.proof, ...s.does].slice(0, 5).map((n) => (
            <blockquote key={n.topic + n.quote}>“{n.quote}” <a href={n.url} target="_blank" rel="noreferrer">{siteOf(n.url)}</a></blockquote>
          ))}
          <p className="quiet">Bars show days with rain. Weather is the average of the last three years, from <a href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a>. Prices are what these pages say, not live fares.</p>
        </div>
      </details>
    </section>
  );
}
