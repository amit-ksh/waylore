import { motion } from "motion/react";
import type { Position } from "../lib";
import type { TripData } from "../Trip";

/** A schematic of where the quests are, drawn from their coordinates. No map tiles needed. */
export default function RouteMap({ quests, you, selected, onSelect }: { quests: TripData["quests"]; you: Position | null; selected?: string; onSelect: (id: string) => void }) {
  const placed = quests.filter((q) => q.stop.lat !== undefined && q.stop.lng !== undefined);
  if (!placed.length) return <div className="glass empty">No map positions for these stops.</div>;

  const lats = placed.map((q) => q.stop.lat!);
  const lngs = placed.map((q) => q.stop.lng!);
  const squeeze = Math.cos((lats[0] * Math.PI) / 180);
  const span = Math.max((Math.max(...lngs) - Math.min(...lngs)) * squeeze, Math.max(...lats) - Math.min(...lats), 0.004);
  const midLat = (Math.max(...lats) + Math.min(...lats)) / 2;
  const midLng = (Math.max(...lngs) + Math.min(...lngs)) / 2;
  const x = (lng: number) => 200 + (((lng - midLng) * squeeze) / span) * 300;
  const y = (lat: number) => 180 - ((lat - midLat) / span) * 280;

  const main = placed.filter((q) => q.type === "main");
  const path = main.map((q, i) => `${i ? "L" : "M"}${x(q.stop.lng!)} ${y(q.stop.lat!)}`).join(" ");
  const near = you && Math.abs(you.lat - midLat) < span && Math.abs(you.lng - midLng) < span;

  return (
    <svg className="map" viewBox="0 0 400 360" role="group" aria-label="Sketch map of your quests. The same stops are listed beside it.">
      <rect width="400" height="360" rx="24" className="map-bg" />
      {[60, 120, 180, 240, 300].map((n) => <path key={n} d={`M0 ${n}H400M${n + 20} 0V360`} className="map-grid" />)}
      {path && <motion.path key={path} d={path} className="map-route" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2 }} />}
      {placed.map((q) => {
        const done = q.checkins.some((c) => c.yours);
        const number = main.indexOf(q) + 1;
        return (
          <g key={q._id} transform={`translate(${x(q.stop.lng!)} ${y(q.stop.lat!)})`} onClick={() => onSelect(q._id)} className="pin">
            <circle r={q.type === "main" ? 17 : 11} className={`pin-dot ${q.type} ${done ? "done" : ""} ${selected === q._id ? "selected" : ""}`} />
            {q.type === "main" && <text y="5" textAnchor="middle">{number}</text>}
            <title>{q.stop.name}</title>
          </g>
        );
      })}
      {near && <circle cx={x(you.lng)} cy={y(you.lat)} r="9" className="you" />}
      <text x="388" y="350" textAnchor="end" className="map-note">Sketch, not to street scale · © OpenStreetMap</text>
    </svg>
  );
}
