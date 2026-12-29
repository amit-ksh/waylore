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
};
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
  const base = (c: Candidate) => c.hearts * 10 + (c.stop.url ? 3 : 0) + matches(c.stop, wishes.interests).length * 4 + (c.stop.lat === undefined ? -2 : 0);

  const anchor = [...candidates].sort((a, b) => base(b) - base(a))[0];
  if (!anchor) return [];

  const styles: [string, (c: Candidate) => number][] = [
    ["Crew favourites", base],
    ["Food trail", (c) => base(c) + (c.stop.kind === "food" ? 20 : 0)],
    ["Close together", (c) => base(c) - Math.min(metres(anchor.stop, c.stop), 20_000) / 300],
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
