// What a time of year means for a trip, in the words both apps show.
import type { FunctionReturnType } from "convex/server";
import type { api } from "../convex/_generated/api";
import { daysIn, isWet, type Note } from "../convex/lib/season";

export type Season = NonNullable<FunctionReturnType<typeof api.seasons.get>>;
export const monthName = (m: number, style: "long" | "short" | "narrow" = "long") => new Date(2025, m - 1, 1).toLocaleDateString("en", { month: style });
const list = (months: number[]) => months.map((m) => monthName(m, "short")).join(", ");

/** The first day of that month still to come. */
export const nextTime = (m: number, today = new Date()) => new Date(today.getFullYear() + (m < today.getMonth() + 1 ? 1 : 0), m - 1, 1);

export function seasonOf(season: Season, month: number) {
  const at = season.months?.[month - 1];
  const on = (topic: Note["topic"]) => season.notes.filter((n) => n.topic === topic && n.months.includes(month));
  const [cheap, pricey, quiet, busy] = [on("cheap"), on("pricey"), on("quiet"), on("busy")];
  const share = at ? at.rainDays / daysIn(month) : 0;
  const all = (topic: Note["topic"]) => [...new Set(season.notes.filter((n) => n.topic === topic).flatMap((n) => n.months))].sort((a, b) => a - b);
  const rain = season.months?.map((m) => m.rainDays) ?? [];
  const least = Math.min(...rain);
  const driest = rain.flatMap((r, i) => (r <= least + 2 ? [i + 1] : []));
  // Only worth saying when it narrows the choice.
  const useful = (months: number[]) => months.length > 0 && months.length <= 6;
  return {
    wet: isWet(at, month),
    sky: at && (share >= 0.5 ? "Rainy" : share >= 0.25 ? "Some rain" : "Mostly dry"),
    weather: at && `${at.low}° to ${at.high}°, ${at.rainDays ? `rain on about ${at.rainDays} of ${daysIn(month)} days` : "hardly any rain"}`,
    // Pages can disagree, or mean different weeks of one month.
    price: cheap.length && pricey.length ? "Prices vary by week" : cheap.length ? "Usually cheaper" : pricey.length ? "Usually pricier" : undefined,
    crowd: quiet.length && busy.length ? undefined : quiet.length ? "Quieter" : busy.length ? "Busy" : undefined,
    good: !pricey.length && cheap.length > 0,
    does: on("do"),
    proof: [...cheap, ...pricey, ...quiet, ...busy],
    better: [
      ...(rain.length && Math.max(...rain) - least >= 5 && useful(driest) ? [`Driest: ${list(driest)}`] : []),
      ...(useful(all("cheap")) ? [`Usually cheaper: ${list(all("cheap"))}`] : []),
    ],
  };
}

const spent = (seconds: number) => {
  const m = Math.max(1, Math.round(seconds / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
};
export type Leg = { mode: "walk" | "drive"; metres: number; seconds: number };
export const legText = (l: Leg) => (l.mode === "walk" ? `${spent(l.seconds)} walk` : `About ${spent(l.seconds)} drive`);
export const travelText = (legs: (Leg | null)[]) => {
  const known = legs.filter((l) => l !== null);
  return known.length ? `About ${spent(known.reduce((n, l) => n + l.seconds, 0))} of travel` : "";
};
