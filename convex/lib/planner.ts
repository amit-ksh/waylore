// Builds plans from stored places. Pure code: a model never invents a stop.
import { byNearest, metres } from "./geo";
import { CITY_REACH } from "./rules";

export type Stop = {
  externalId: string;
  name: string;
  kind: "sight" | "food" | "activity" | "event";
  lat?: number;
  lng?: number;
  quote?: string;
  url?: string;
  photo?: { url: string; credit: string };
};
/** Copies only the fields a trip keeps, whatever else the stored place carries. */
export const toStop = ({ externalId, name, kind, lat, lng, quote, url, photo }: Stop): Stop => ({ externalId, name, kind, lat, lng, quote, url, photo });

/** picked: someone put this place on the trip by hand, so every plan must include it. */
export type Candidate = { stop: Stop; hearts: number; picked?: boolean; fame?: number };
/** wet: rain on most days of the trip's month, which makes a roof worth something. */
export type Wishes = { interests: string[]; pace: "easy" | "full"; lowestLimit?: number; wet?: { rainDays: number; month: number } };
export type Draft = { title: string; stops: { day: number; stop: Stop }[]; estCost?: number; reasons: string[] };

export function tripDays(start: string, end: string): number {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  return Number.isFinite(days) ? Math.min(5, Math.max(1, days)) : 1;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** How many days a trip has, for moving stops between them. Plans themselves cover five at most. */
export function daysOf(start: string, end: string): number {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  return Number.isFinite(days) ? Math.min(30, Math.max(1, days)) : 1;
}

/** The main stops in their new order after one is put on a day at a position. Days are renumbered from what results. */
export function rearrange<T extends { id: string; day: number }>(stops: T[], id: string, day: number, at: number): { id: string; day: number }[] {
  const rest = stops.filter((s) => s.id !== id).map(({ id, day }) => ({ id, day }));
  const before = rest.filter((s) => s.day < day);
  const same = rest.filter((s) => s.day === day);
  same.splice(Math.max(0, Math.min(same.length, at)), 0, { id, day });
  return [...before, ...same, ...rest.filter((s) => s.day > day)];
}

/** Where a stop goes when nudged earlier or later: past the end of a day it joins the next one. Null at either end of the trip. */
export function nudge(stops: { id: string; day: number }[], id: string, by: -1 | 1, days: number): { day: number; at: number } | null {
  const me = stops.find((s) => s.id === id)!;
  const same = stops.filter((s) => s.day === me.day);
  const i = same.indexOf(me) + by;
  if (i >= 0 && i < same.length) return { day: me.day, at: i };
  const day = me.day + by;
  if (day < 1 || day > days) return null;
  return { day, at: by < 0 ? stops.filter((s) => s.day === day).length : 0 };
}

/** Other places of the same kind to have instead: near the stop it replaces, and better known ones first. */
export function alternatives<T extends Stop & { fame?: number }>(places: T[], stop: Stop, taken: Set<string>): (T & { gap?: number })[] {
  return places
    .filter((p) => p.kind === stop.kind && !taken.has(p.externalId))
    .map((p) => {
      const m = metres(p, stop);
      return { ...p, gap: Number.isFinite(m) ? Math.round(m) : undefined };
    })
    .sort((a, b) => worth(b) - worth(a) || a.name.localeCompare(b.name))
    .slice(0, 6);
}
const worth = (p: { url?: string; fame?: number; photo?: unknown; gap?: number }) => (p.url ? 6 : 0) + Math.min(5, p.fame ?? 0) * 2 + (p.photo ? 4 : 0) - (p.gap === undefined ? 8 : p.gap / 1500);

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
const stem = (w: string) => w.replace(/(?<=..)(ies|s)$/, (end) => (end === "ies" ? "y" : ""));

// What people say, and the words places use for it.
const MEANS: Record<string, string[]> = {
  garden: ["garden", "park", "botanical", "glasshouse"],
  nature: ["park", "lake", "garden", "forest", "hill", "wildlife", "national", "falls", "beach"],
  history: ["fort", "palace", "heritage", "monument", "historic", "historical", "history", "century", "ancient", "museum", "colonial", "ruin"],
  temple: ["temple", "shrine", "mosque", "church", "cathedral", "basilica", "monastery"],
  museum: ["museum", "gallery"],
  art: ["art", "gallery", "mural", "sculpture"],
  shopping: ["market", "bazaar", "bazar", "shopping", "mall", "craft"],
  coffee: ["coffee", "cafe"],
  architecture: ["palace", "architecture", "building", "cathedral", "temple"],
};

const UNDER_ROOF = /\b(museum|gallery|aquarium|mall|theatre|theater|cinema|planetarium|palace|spa|cooking class|science cent(er|re))\b/i;
const OPEN_AIR = /\b(beach|trek\w*|hik\w*|walk|waterfalls?|falls|terraces?|viewpoint|point|hill|mount|mountain|park|garden|gardens|lake|safari|zoo)\b/i;
export const underRoof = (s: Stop) => s.kind !== "food" && UNDER_ROOF.test(s.name);
/** In a rainy month a roof counts for something and the open air a little against. The best known places still win. */
const shelter = (s: Stop) => (underRoof(s) ? 7 : s.kind !== "food" && OPEN_AIR.test(s.name) ? -4 : 0);

/** Which interests a place answers, going by its name, kind and quote. */
export function matches(stop: Stop, interests: string[]): string[] {
  const text = new Set(words(`${stop.kind} ${stop.name} ${stop.quote ?? ""}`).map(stem));
  return interests.filter((i) => words(i).map(stem).some((w) => (MEANS[w] ?? [w]).some((m) => text.has(stem(m)))));
}

const middle = (values: (number | undefined)[]) => {
  const known = values.filter((n): n is number => n !== undefined).sort((a, b) => a - b);
  return known[Math.floor(known.length / 2)];
};
const centreOf = (stops: Stop[]) => ({ lat: middle(stops.map((s) => s.lat)), lng: middle(stops.map((s) => s.lng)) });
/** Unknown distances count as moderately far, so they neither win nor vanish. */
const gap = (a: { lat?: number; lng?: number }, b: { lat?: number; lng?: number }) => {
  const m = metres(a, b);
  return Number.isFinite(m) ? m : 4000;
};

/** Splits stops into days that each stay in one part of the city. */
function intoDays(stops: Stop[], days: number, perDay: number): Stop[][] {
  const centre = centreOf(stops);
  const out: Stop[][] = [];
  let left = [...stops];
  for (let day = 0; day < days && left.length; day++) {
    // Start from the outermost place left, then take its nearest neighbours.
    const seed = left.reduce((far, s) => (gap(centre, s) > gap(centre, far) ? s : far));
    const size = Math.min(perDay, Math.ceil(left.length / (days - day)));
    const group = [...left].sort((a, b) => (a === seed ? -1 : b === seed ? 1 : gap(seed, a) - gap(seed, b))).slice(0, size);
    left = left.filter((s) => !group.includes(s));
    out.push(group);
  }
  // Begin with the most central day.
  return out.sort((a, b) => gap(centre, centreOf(a)) - gap(centre, centreOf(b)));
}

/**
 * costs are per person estimates keyed by externalId. When a limit and costs exist, a day never exceeds
 * the limit, and a place with no estimate is left out rather than assumed free, unless someone picked it.
 */
export function buildPlans(candidates: Candidate[], wishes: Wishes, days: number, costs?: Record<string, number>, reach = CITY_REACH): Draft[] {
  if (!candidates.length) return [];
  const perDay = wishes.pace === "full" ? 5 : 3;
  const limit = costs ? wishes.lowestLimit : undefined;
  const costOf = (s: Stop) => costs?.[s.externalId];
  const picked = new Set(candidates.filter((c) => c.picked).map((c) => c.stop.externalId));
  const allowed = candidates.filter((c) => limit === undefined || c.picked || (costOf(c.stop) !== undefined && costOf(c.stop)! <= limit));

  // Measured from the middle of the city, so a place far outside does not land in an easy day. Across an island, far is further.
  const centre = centreOf(candidates.map((c) => c.stop));
  const remote = (s: Stop) => (Number.isFinite(metres(centre, s)) ? Math.max(0, (metres(centre, s) * CITY_REACH) / reach - 7000) / 1000 : 0);
  const base = (c: Candidate) =>
    (c.picked ? 200 : 0) +
    c.hearts * 10 +
    (c.stop.url ? 6 : 0) +
    Math.min(5, c.fame ?? 0) * 2 +
    (c.stop.photo ? 4 : 0) +
    // A wish counts for more at a place people write about than at a name on the map.
    matches(c.stop, wishes.interests).length * (c.stop.url ? 6 : 3) +
    (c.stop.lat === undefined ? -2 : 0) +
    (wishes.wet ? shelter(c.stop) : 0) -
    remote(c.stop);

  // The third plan steers away from what the first two already offer.
  const offered = new Set<string>();
  const styles: { title: string; meals: number; score: (c: Candidate) => number }[] = [
    { title: "Crew favourites", meals: 1, score: base },
    { title: "Food trail", meals: perDay - 1, score: base },
    { title: "Something different", meals: 1, score: (c) => base(c) - (offered.has(c.stop.externalId) && !c.picked ? 100 : 0) },
  ];

  const plans: Draft[] = [];
  const seen = new Set<string>();
  for (const { title, meals, score } of styles) {
    const ranked = [...allowed].sort((a, b) => score(b) - score(a) || a.stop.name.localeCompare(b.stop.name)).map((c) => c.stop);
    const food = ranked.filter((s) => s.kind === "food");
    const rest = ranked.filter((s) => s.kind !== "food");
    const mealsWanted = Math.min(food.length, Math.max(meals * days, food.filter((s) => picked.has(s.externalId)).length));
    const others = rest.slice(0, Math.max(perDay * days - mealsWanted, rest.filter((s) => picked.has(s.externalId)).length));
    const groups = others.length ? intoDays(others, days, Math.max(perDay, Math.ceil(others.length / days))) : [];
    while (groups.length < days && (food.length > meals * groups.length || !groups.length)) groups.push([]);

    // Each day gets meals near where it already is, best first.
    const menu = food.slice(0, Math.max(mealsWanted * 3, mealsWanted));
    for (const group of groups) {
      const here = centreOf(group);
      for (let i = 0; i < meals && menu.length; i++) {
        const value = (s: Stop) => (picked.has(s.externalId) ? 1000 : 0) - menu.indexOf(s) - gap(here, s) / 400;
        const best = menu.reduce((a, b) => (value(b) > value(a) ? b : a));
        menu.splice(menu.indexOf(best), 1);
        group.push(best);
      }
    }

    const stops: Draft["stops"] = [];
    let dearest = 0;
    groups.forEach((group, i) => {
      const spend = () => group.reduce((n, s) => n + (costOf(s) ?? 0), 0);
      // Over budget: drop the dearest place nobody asked for.
      while (limit !== undefined && spend() > limit) {
        const spare = group.filter((s) => !picked.has(s.externalId)).sort((a, b) => (costOf(b) ?? 0) - (costOf(a) ?? 0))[0];
        if (!spare) break;
        group.splice(group.indexOf(spare), 1);
      }
      dearest = Math.max(dearest, spend());
      const start = group.filter((s) => s.kind !== "food").sort((a, b) => gap(centre, b) - gap(centre, a))[0];
      stops.push(...byNearest(start ? [start, ...group.filter((s) => s !== start)] : group).map((stop) => ({ day: i + 1, stop })));
    });

    const signature = stops.map((s) => s.stop.externalId).sort().join("|");
    if (!stops.length || seen.has(signature)) continue;
    seen.add(signature);
    for (const { stop } of stops) offered.add(stop.externalId);

    const liked = [...new Set(stops.flatMap((s) => matches(s.stop, wishes.interests)))];
    const hearted = stops.filter((s) => candidates.some((c) => c.hearts > 0 && c.stop.externalId === s.stop.externalId)).length;
    const dry = wishes.wet ? stops.filter((s) => underRoof(s.stop)).length : 0;
    const own = stops.filter((s) => picked.has(s.stop.externalId)).length;
    const priced = costs && stops.every((s) => costOf(s.stop) !== undefined);
    plans.push({
      title,
      stops,
      estCost: priced ? Math.round(dearest) : undefined,
      reasons: [
        ...(own ? [own === 1 ? "Includes the place you picked" : `Includes all ${own} places you picked`] : []),
        ...(hearted ? [`${hearted} ${hearted === 1 ? "stop" : "stops"} your crew hearted`] : []),
        ...(wishes.wet && dry ? [`${dry} indoor ${dry === 1 ? "stop" : "stops"}, as ${MONTHS[wishes.wet.month - 1]} has rain on about ${wishes.wet.rainDays} days`] : []),
        ...(liked.length ? [`Matches ${liked.slice(0, 3).join(", ")}`] : []),
        ...(limit !== undefined && priced && dearest <= limit ? ["Within every private limit, on AI cost estimates"] : []),
      ],
    });
  }
  return plans;
}

/** Popular places near the main stops, mixed so that no more than two are of one kind. */
export function sideQuests<T extends Stop>(places: T[], main: Stop[], loved: (id: string) => number, within: number): T[] {
  const perKind: Record<string, number> = {};
  return places
    .filter((p) => !main.some((m) => m.externalId === p.externalId) && main.some((m) => metres(m, p) <= within))
    .sort((a, b) => loved(b.externalId) - loved(a.externalId) || Number(Boolean(b.url)) - Number(Boolean(a.url)) || a.name.localeCompare(b.name))
    .filter((p) => (perKind[p.kind] = (perKind[p.kind] ?? 0) + 1) <= 2)
    .slice(0, 6);
}

/** Web ideas first, best known at the top, then map places taking turns by kind, so one kind never fills the screen. */
export function mixed<T extends { kind: string; name: string; url?: string; fame?: number }>(places: T[]): T[] {
  const turn: Record<string, number> = {};
  const lead = ["sight", "food", "activity", "event"];
  return [...places]
    .sort(
      (a, b) =>
        Number(Boolean(b.url)) - Number(Boolean(a.url)) || (a.url ? lead.indexOf(a.kind) - lead.indexOf(b.kind) || (b.fame ?? 0) - (a.fame ?? 0) : 0) || a.name.localeCompare(b.name),
    )
    .map((p) => ({ p, web: p.url ? 0 : 1, n: (turn[`${Boolean(p.url)}${p.kind}`] = (turn[`${Boolean(p.url)}${p.kind}`] ?? 0) + 1) }))
    .sort((a, b) => a.web - b.web || (a.web ? a.n - b.n || a.p.kind.localeCompare(b.p.kind) : 0))
    .map((x) => x.p);
}
