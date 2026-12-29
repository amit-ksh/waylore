import type { TripData } from "../Trip";
import type { Pin, Scene } from "../world/scene";

type Quest = TripData["quests"][number];
export const mine = (q: Quest) => q.checkins.find((c) => c.yours);
/** Main quest first, then side quests, each in day order. */
export const inOrder = (data: TripData) => [...data.quests].sort((a, b) => a.type.localeCompare(b.type) || a.day - b.day || a.order - b.order);

export function placeOf(data: TripData): Scene["place"] {
  const { lat, lng } = data.city;
  const first = data.quests.find((q) => q.stop.lat !== undefined)?.stop;
  if (lat !== undefined && lng !== undefined) return { key: data.trip.cityKey, lat, lng };
  return first ? { key: data.trip.cityKey, lat: first.lat!, lng: first.lng! } : null;
}

export function pinsOf(quests: Quest[]): Pin[] {
  let n = 0;
  return quests.flatMap((q): Pin[] => {
    const number = q.type === "main" ? ++n : undefined;
    const { lat, lng, name, kind, photo } = q.stop;
    return lat === undefined || lng === undefined ? [] : [{ id: q._id, lat, lng, name, kind, photo, number, taken: true, done: Boolean(mine(q)), rank: number ? 300 - number : 100 }];
  });
}
export const pinsKey = (pins: Pin[]) => pins.map((p) => `${p.id}${p.number}${p.done}${p.lat}`).join();
