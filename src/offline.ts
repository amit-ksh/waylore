import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Doc, Id } from "../convex/_generated/dataModel";
import type { Position } from "./lib";
import { thumb } from "./ui";

// A saved city is kept in three places: its data in local storage, its map and photos in the browser's
// cache, and the app itself in the same cache, where the service worker (public/sw.js) finds it.
const CACHE = "waylore-saved";
const APP = "waylore-app";
const TILES = "https://tiles.openfreemap.org";

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  addEventListener("online", l);
  addEventListener("offline", l);
  return () => {
    listeners.delete(l);
    removeEventListener("online", l);
    removeEventListener("offline", l);
  };
};
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine);

const read = <T,>(name: string): T | undefined => {
  try {
    const text = localStorage.getItem(`waylore-kept:${name}`);
    return text ? (JSON.parse(text) as T) : undefined;
  } catch {
    return undefined;
  }
};
const write = (name: string, value: unknown) => {
  try {
    if (value === undefined) localStorage.removeItem(`waylore-kept:${name}`);
    else localStorage.setItem(`waylore-kept:${name}`, JSON.stringify(value));
  } catch {}
};

export type SavedCity = { key: string; name: string; at: number };
let savedCities = read<SavedCity[]>("cities") ?? [];
export const useSavedCities = () => useSyncExternalStore(subscribe, () => savedCities);
export const isSaved = (key?: string) => savedCities.some((c) => c.key === key);

// Goes up when kept copies are forgotten, so screens that are open let go of theirs too.
let person = 0;

/** Live data when there is any, and the last kept copy until then. Kept only when asked to. */
export function useKept<T>(name: string | undefined, live: T | undefined, keep: boolean): T | undefined {
  useEffect(() => {
    if (name && keep && live) write(name, live);
  }, [name, live, keep]);
  const now = useSyncExternalStore(subscribe, () => person);
  const kept = useMemo(() => (name ? read<T>(name) : undefined), [name, now]);
  return live ?? kept;
}

/** Forgets what belongs to a person, when they sign out. Saved maps stay. */
export function forgetPerson() {
  try {
    for (const k of Object.keys(localStorage)) if (/^waylore-kept:(me$|trip:|trips$|later$|owner$)/.test(k)) localStorage.removeItem(k);
  } catch {}
  person++;
  setWaiting([]);
}
/** Someone else signing in on this browser must not find the last person's things. */
export function belongsTo(id: string) {
  if (read("owner") === id) return;
  forgetPerson();
  write("owner", id);
}

// --- the map ---
/** Tile addresses carry the date the map was built. Saved ones are filed without it, so an update does not orphan them. */
const filed = (url: string) => url.replace(/\/planet\/\d[^/]*\//, "/planet/saved/");

/** Fetches part of the map, or finds it among saved cities when there is no connection. */
export async function mapPart(url: string, signal?: AbortSignal): Promise<Response> {
  const saved = async () => (await caches.open(CACHE)).match(filed(url), { ignoreVary: true });
  if (!navigator.onLine) {
    const hit = await saved();
    if (hit) return hit;
  }
  try {
    const res = await fetch(url, { signal });
    if (res.ok) return res;
    return (await saved()) ?? res;
  } catch (e) {
    const hit = signal?.aborted ? undefined : await saved();
    if (hit) return hit;
    throw e;
  }
}

const tileAt = (lat: number, lng: number, z: number) => {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return { x: Math.floor(((lng + 180) / 360) * n), y: Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n) };
};
/** The world from afar, then closer and closer around the city: about 7 kilometres each way. */
export function tilesFor(city: Position): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let z = 0; z <= 14; z++) {
    if (z <= 2) {
      for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) out.push([z, x, y]);
      continue;
    }
    const dLat = 7 / 110.5;
    const dLng = dLat / Math.cos((city.lat * Math.PI) / 180);
    const a = tileAt(city.lat + dLat, city.lng - dLng, z);
    const b = tileAt(city.lat - dLat, city.lng + dLng, z);
    for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) out.push([z, x, y]);
  }
  return out;
}

async function saveApp() {
  const list = (await (await fetch("/offline.json", { cache: "no-store" })).json()) as string[];
  const cache = await caches.open(APP);
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  // Built files are named after their contents, so ones already here are still right.
  await Promise.all(list.filter((f) => !have.has(f) || !f.startsWith("/assets/")).map((f) => cache.add(new Request(f, { cache: "no-cache" }))));
  await Promise.all([...have].filter((f) => !list.includes(f)).map((f) => cache.delete(f)));
}

/** Saves a city for use without a connection, reporting how far it has got from 0 to 1. */
export async function saveCity(data: { city: Doc<"cities">; places: Doc<"places">[] }, onStep: (share: number) => void) {
  const { city, places } = data;
  if (city.lat === undefined || city.lng === undefined) throw new Error("Uncaught Error: This city has no position yet. Try again in a moment.");
  const cache = await caches.open(CACHE);
  const plan = await fetch(`${TILES}/planet`);
  const template = ((await plan.clone().json()) as { tiles: string[] }).tiles[0];
  await cache.put(filed(`${TILES}/planet`), plan);
  const fonts = ["Noto Sans Regular", "Noto Sans Bold"].flatMap((f) => ["0-255", "256-511", "8192-8447"].map((r) => `${TILES}/fonts/${encodeURIComponent(f)}/${r}.pbf`));
  const tiles = tilesFor({ lat: city.lat, lng: city.lng }).map(([z, x, y]) => template.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)));
  const photos = [city.photo, ...places.map((p) => p.photo)].flatMap((p) => (p ? [thumb(p.url), thumb(p.url, 500), p.url] : []));
  const jobs = [...tiles, ...fonts, ...new Set(photos)];

  let done = 0;
  let lost = 0;
  const queue = [...jobs];
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      try {
        const key = filed(url);
        if (!(await cache.match(key, { ignoreVary: true }))) {
          const res = await fetch(url);
          if (res.ok || res.status === 204) await cache.put(key, res);
          else if (!photos.includes(url)) lost++;
        }
      } catch {
        if (!photos.includes(url)) lost++;
      }
      onStep(++done / jobs.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  // A missing photo only shows a toy; a missing piece of map would be a hole.
  if (lost > 0) throw new Error("Uncaught Error: Some of the map did not arrive. Check your connection and try again.");
  if (import.meta.env.PROD) await saveApp();
  write(`city:${city.key}`, data);
  savedCities = [...savedCities.filter((c) => c.key !== city.key), { key: city.key, name: city.name, at: Date.now() }];
  write("cities", savedCities);
  tell();
}

/** Removes one saved city. The map parts it shared go with the last one. */
export async function dropCity(key: string) {
  savedCities = savedCities.filter((c) => c.key !== key);
  write("cities", savedCities);
  write(`city:${key}`, undefined);
  if (!savedCities.length) await caches.delete(CACHE);
  tell();
}

/** Starts the service worker, and keeps the saved app up to date with the one online. */
export function startOffline() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.register("/sw.js").then(() => (savedCities.length && navigator.onLine ? saveApp() : undefined)).catch(() => {});
}

// --- check-ins made without a connection ---
export type Later = { tripId: Id<"trips">; questId: Id<"quests">; name: string; lat?: number; lng?: number; day: string };
let waiting = read<Later[]>("later") ?? [];
export const useWaiting = () => useSyncExternalStore(subscribe, () => waiting);
const setWaiting = (next: Later[]) => {
  waiting = next;
  write("later", next.length ? next : undefined);
  tell();
};
export const checkInLater = (c: Later) => setWaiting([...waiting.filter((w) => w.questId !== c.questId), c]);
export const sentLater = (c: Later) => setWaiting(waiting.filter((w) => w.questId !== c.questId));

/** Remembers how a save is going, for one city's button. */
export function useSaving() {
  const [share, setShare] = useState<number | null>(null);
  return { share, setShare };
}
