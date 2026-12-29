import { useState } from "react";
import { motion } from "motion/react";
import { go, shortDate } from "../lib";
import type { TabProps } from "../Trip";
import { Scene } from "../ui";

export default function Summary({ data, tripId }: TabProps) {
  const [copied, setCopied] = useState(false);
  const visited = data.quests.filter((q) => q.checkins.length);
  const main = visited.filter((q) => q.type === "main").length;
  const side = visited.length - main;
  const points = data.members.reduce((n, m) => n + m.points, 0);
  const text = `Our ${data.trip.name}: ${main} main stops and ${side} side quests, ${points} points on Waylore.`;

  return (
    <div className="columns">
      <div className="photo tall">
        <Scene />
        <div className="photo-text">
          <h3>{data.trip.name}</h3>
          <p>{shortDate(data.trip.startDate)} to {shortDate(data.trip.endDate)}</p>
          <dl className="stats">
            <div><dt>Main stops</dt><dd>{main}</dd></div>
            <div><dt>Side quests</dt><dd>{side}</dd></div>
            <div><dt>Points</dt><dd>{points}</dd></div>
          </dl>
        </div>
      </div>
      <section className="glass">
        <h2>What you collected</h2>
        {visited.length === 0 ? (
          <>
            <p className="muted">Nothing yet. Check in at a stop and it appears here.</p>
            <button className="btn" onClick={() => go(`/trip/${tripId}?tab=quests`)}>Go to quests</button>
          </>
        ) : (
          <>
            <ul className="stops">
              {visited.map((q, i) => (
                <motion.li key={q._id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}>
                  <b>{q.stop.name}</b> <span className="muted small">{q.checkins.map((c) => c.name).join(", ")}</span>
                </motion.li>
              ))}
            </ul>
            <button
              className="btn"
              onClick={async () => {
                try {
                  if (navigator.share) await navigator.share({ text });
                  else {
                    await navigator.clipboard.writeText(text);
                    setCopied(true);
                  }
                } catch {
                  // Closing the share sheet is not an error.
                }
              }}
            >
              {copied ? "Copied" : "Share the trip"}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
