// What the website and the phone app must agree on: worth, levels, badges, words and distances.
import type { FunctionReturnType } from "convex/server";
import type { api } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import { away, metres } from "../convex/lib/geo";

export type Kind = Doc<"places">["kind"];
export type ToyName = Kind | "coin" | "flag" | "chest" | "compass" | "suitcase" | "flame";
export const kindName: Record<Kind, string> = { sight: "Sight", food: "Food", activity: "Activity", event: "Event" };
/** What the quest asks of you. Said by us, so it promises nothing about the place. */
export const deed: Record<Kind, string> = { sight: "Go and see it", food: "Taste something here", activity: "Give it a go", event: "Be there" };

/** The message from a Convex error, without the server framing. */
export function reason(e: unknown): string {
  const said = e instanceof Error && "data" in e ? e.data : undefined;
  if (typeof said === "string") return said;
  const text = e instanceof Error ? e.message : String(e);
  return /Uncaught Error: ([^\n]+?)(?: at |\n|$)/.exec(text)?.[1] ?? "That did not work. Check your connection and try again.";
}

export const isoDay = (offset = 0) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const day = (iso: string) => new Date(`${iso}T00:00:00`);
const range = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
export const datesText = (start: string, end: string) =>
  // Not every phone can format a range itself.
  range.formatRange ? range.formatRange(day(start), day(end)) : start === end ? range.format(day(start)) : `${range.format(day(start))} – ${range.format(day(end))}`;
export const dayText = (start: string, n: number) => {
  const d = day(start);
  d.setDate(d.getDate() + n - 1);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};

export function money(amount: number, currency?: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency!, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${Math.round(amount)} ${currency ?? ""}`.trim();
  }
}

/** What a check-in is worth: at the place, or in the city when a place has no pin. The server decides; this is only for showing. */
export const WORTH = { main: { near: 100, far: 30 }, side: { near: 40, far: 10 } } as const;
type Spot = { lat?: number };
export const worthOf = (type: keyof typeof WORTH, stop: Spot) => WORTH[type][stop.lat === undefined ? "far" : "near"];
/** Nothing more to earn here. Older check-ins made from afar can still be topped up by going. */
export const isDone = (visit: { method: string } | undefined, stop: Spot) => Boolean(visit && (visit.method === "verified" || stop.lat === undefined));

const TITLES = [[1, "Newcomer"], [2, "Wanderer"], [4, "Explorer"], [6, "Pathfinder"], [9, "Local legend"]] as const;
const xpFor = (level: number) => 25 * (level - 1) * (level + 2);
/** Levels come at 100, 250, 450, 700, 1,000 XP and so on, each a little further than the last. */
export function levelOf(xp: number) {
  const level = Math.floor((-1 + Math.sqrt(1 + 4 * (2 + xp / 25))) / 2);
  const from = xpFor(level);
  const to = xpFor(level + 1);
  return { level, title: TITLES.findLast(([at]) => level >= at)![1], left: to - xp, progress: (xp - from) / (to - from) };
}

export const siteOf = (url: string) => /^https?:\/\/(?:www\.)?([^/:]+)/.exec(url)?.[1] ?? url;
export { away };

export type Position = { lat: number; lng: number };

export const minutes = (seconds: number) => {
  const m = Math.max(1, Math.round(seconds / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

export type Passport = NonNullable<FunctionReturnType<typeof api.users.passport>>;
export type Badge = { id: string; name: string; how: string; toy: ToyName; have: number; need: number };

/** Every badge is counted from real check-ins. */
export function badgesOf({ count, cities }: Passport): Badge[] {
  return [
    { id: "first", name: "First steps", how: "Check in once", toy: "compass", have: count.total, need: 1 },
    { id: "spot", name: "On the spot", how: "Check in right at the place", toy: "flag", have: count.verified, need: 1 },
    { id: "sight", name: "Sightseer", how: "See 5 sights", toy: "sight", have: count.sight, need: 5 },
    { id: "food", name: "Good taste", how: "Eat at 5 places", toy: "food", have: count.food, need: 5 },
    { id: "activity", name: "Up for it", how: "Try 3 activities", toy: "activity", have: count.activity, need: 3 },
    { id: "event", name: "Right on time", how: "Make it to an event", toy: "event", have: count.event, need: 1 },
    { id: "side", name: "Side tracked", how: "Finish 10 side quests", toy: "coin", have: count.side, need: 10 },
    { id: "chest", name: "Main quest", how: "Finish every main stop of a trip", toy: "chest", have: count.finished, need: 1 },
    { id: "cities", name: "City hopper", how: "Check in in 2 cities", toy: "suitcase", have: cities.length, need: 2 },
  ];
}
export const isWon = (b: Badge) => b.have >= b.need;

export type Route = NonNullable<FunctionReturnType<typeof api.routes.between>>;
export type Mode = "walk" | "bicycle" | "drive";

/** Where someone is along a route: how far off it, what is left, and which step comes next. */
export function along(route: Route, at: Position) {
  const { line } = route;
  const point = (i: number) => ({ lng: line[i * 2], lat: line[i * 2 + 1] });
  const n = line.length / 2;
  let off = Infinity;
  let walked = 0;
  let here = 0;
  for (let i = 0; i < n; i++) {
    if (i) walked += metres(point(i - 1), point(i));
    const d = metres(at, point(i));
    if (d < off) {
      off = d;
      here = walked;
    }
  }
  // The thinned line is a little shorter than the real one, so share the difference out.
  const done = walked ? (here / walked) * route.metres : 0;
  let start = 0;
  let step = route.steps.length - 1;
  for (let i = 0; i < route.steps.length; i++) {
    start += route.steps[i].metres;
    if (start > done + 8) {
      step = i;
      break;
    }
  }
  const next = route.steps[step + 1] ?? route.steps[step];
  return { off, left: Math.max(0, route.metres - done), share: walked ? here / walked : 0, step: route.steps[step], next, toNext: Math.max(0, start - done) };
}
