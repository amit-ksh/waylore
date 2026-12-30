export const CHECKIN_METRES = 150;
export const SIDE_QUEST_METRES = 1500;

export type Point = { lat?: number; lng?: number };

/** Great-circle distance in metres, or Infinity when either point is unknown. */
export function metres(a: Point, b: Point): number {
  if (a.lat === undefined || a.lng === undefined || b.lat === undefined || b.lng === undefined) return Infinity;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Map services time a drive on empty roads: 2.5 km through a town came back as 2 minutes. This never goes
 * below 25 km/h for the first 10 km and 43 km/h after that. Still a rough figure, so it is shown as "about".
 */
export const drivingTime = (metres: number, seconds: number) => Math.round(Math.max(seconds, Math.min(metres, 10_000) / 7 + Math.max(0, metres - 10_000) / 12));

/** Visits each point's nearest unvisited neighbour, starting from the first. */
export function byNearest<T extends Point>(points: T[]): T[] {
  const left = points.slice(1);
  const out = points.slice(0, 1);
  while (left.length) {
    const last = out[out.length - 1];
    let best = 0;
    for (let i = 1; i < left.length; i++) if (metres(last, left[i]) < metres(last, left[best])) best = i;
    out.push(...left.splice(best, 1));
  }
  return out;
}
