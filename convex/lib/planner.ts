// Builds plans from stored places. Pure code: a model never invents a stop.
import { byNearest, metres } from "./geo";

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

export type Candidate = { stop: Stop; hearts: number };
export type Wishes = { interests: string[]; pace: "easy" | "full"; lowestLimit?: number };
export type Draft = { title: string; stops: { day: number; stop: Stop }[]; estCost?: number; reasons: string[] };

export function tripDays(start: string, end: string): number {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  return Number.isFinite(days) ? Math.min(5, Math.max(1, days)) : 1;
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);

export function matches(stop: Stop, interests: string[]): string[] {
  const text = ` ${words(`${stop.kind} ${stop.name} ${stop.quote ?? ""}`).join(" ")} `;
  return interests.filter((i) => words(i).some((w) => text.includes(` ${w.replace(/s$/, "")}`)));
}

/**
 * costs are per person estimates keyed by externalId. When a limit and costs exist, a day never exceeds
 * the limit, and a stop with no estimate is left out rather than assumed free.
 */
export function buildPlans(candidates: Candidate[], wishes: Wishes, days: number, costs?: Record<string, number>): Draft[] {
  const perDay = wishes.pace === "full" ? 5 : 3;
  const limit = costs ? wishes.lowestLimit : undefined;
  // The middle of the city, so a place far outside does not land in an easy day.
  const middle = (values: (number | undefined)[]) => values.filter((n): n is number => n !== undefined).sort((a, b) => a - b)[Math.floor(values.filter((n) => n !== undefined).length / 2)];
  const centre = { lat: middle(candidates.map((c) => c.stop.lat)), lng: middle(candidates.map((c) => c.stop.lng)) };
  const remote = (s: Stop) => {
    const away = metres(centre, s);
    return Number.isFinite(away) ? Math.max(0, away - 7000) / 1000 : 0;
  };
  const base = (c: Candidate) => c.hearts * 10 - remote(c.stop) + (c.stop.url ? 3 : 0) + matches(c.stop, wishes.interests).length * 4 + (c.stop.lat === undefined ? -2 : 0);

  if (!candidates.length) return [];
  // The third plan steers away from what the first two already offer, and keeps its stops near each other.
  const offered = new Set<string>();
  let anchor: Stop | undefined;
  const fresh = (c: Candidate) => {
    anchor ??= candidates.filter((x) => !offered.has(x.stop.externalId)).sort((x, y) => base(y) - base(x))[0]?.stop ?? c.stop;
    return base(c) - (offered.has(c.stop.externalId) ? 100 : 0) - Math.min(metres(anchor, c.stop), 20_000) / 300;
  };

  const styles: [string, (c: Candidate) => number][] = [
    ["Crew favourites", base],
    ["Food trail", (c) => base(c) + (c.stop.kind === "food" ? 20 : 0)],
    ["Something different", fresh],
  ];

  const plans: Draft[] = [];
  const seen = new Set<string>();
  for (const [title, score] of styles) {
    const ranked = [...candidates].sort((a, b) => score(b) - score(a) || a.stop.name.localeCompare(b.stop.name));
    const used = new Set<string>();
    const stops: Draft["stops"] = [];
    let dearest = 0;
    for (let day = 1; day <= days; day++) {
      const today: Stop[] = [];
      let spend = 0;
      for (const { stop } of ranked) {
        if (today.length === perDay) break;
        if (used.has(stop.externalId)) continue;
        const cost = costs?.[stop.externalId];
        if (limit !== undefined && (cost === undefined || spend + cost > limit)) continue;
        // Food should break up a day, not fill it, unless that is the point of the plan.
        if (title !== "Food trail" && stop.kind === "food" && today.filter((s) => s.kind === "food").length >= 1) continue;
        used.add(stop.externalId);
        today.push(stop);
        spend += cost ?? 0;
      }
      dearest = Math.max(dearest, spend);
      stops.push(...byNearest(today).map((stop) => ({ day, stop })));
    }
    const signature = stops.map((s) => s.stop.externalId).sort().join("|");
    if (!stops.length || seen.has(signature)) continue;
    seen.add(signature);
    for (const { stop } of stops) offered.add(stop.externalId);

    const liked = [...new Set(stops.flatMap((s) => matches(s.stop, wishes.interests)))];
    const hearted = stops.filter((s) => candidates.some((c) => c.hearts > 0 && c.stop.externalId === s.stop.externalId)).length;
    const reasons = [
      ...(hearted ? [`${hearted} stop${hearted > 1 ? "s" : ""} your crew hearted`] : []),
      ...(liked.length ? [`Matches ${liked.slice(0, 3).join(", ")}`] : []),
      ...(limit !== undefined ? ["Within every private limit, on AI cost estimates"] : []),
    ];
    const allCosted = costs && stops.every((s) => costs[s.stop.externalId] !== undefined);
    plans.push({ title, stops, reasons, estCost: allCosted ? Math.round(dearest) : undefined });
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

/** Web ideas first, then map places taking turns by kind, so one kind never fills the screen. */
export function mixed<T extends { kind: string; name: string; url?: string }>(places: T[]): T[] {
  const turn: Record<string, number> = {};
  const lead = ["sight", "food", "activity", "event"];
  return [...places]
    .sort(
      (a, b) =>
        Number(Boolean(b.url)) - Number(Boolean(a.url)) || (a.url ? lead.indexOf(a.kind) - lead.indexOf(b.kind) : 0) || a.name.localeCompare(b.name),
    )
    .map((p) => ({ p, web: p.url ? 0 : 1, n: (turn[`${Boolean(p.url)}${p.kind}`] = (turn[`${Boolean(p.url)}${p.kind}`] ?? 0) + 1) }))
    .sort((a, b) => a.web - b.web || (a.web ? a.n - b.n || a.p.kind.localeCompare(b.p.kind) : 0))
    .map((x) => x.p);
}
