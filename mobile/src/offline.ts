import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { OfflineManager } from "@maplibre/maplibre-react-native";
import { Image } from "expo-image";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { thumb } from "./ui";

// What is kept on the phone: a copy in memory for instant screens, written through to storage.
const mem = new Map<string, unknown>();
const PRE = "waylore:";
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export async function loadKept() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PRE));
  for (const [k, v] of await AsyncStorage.multiGet(keys)) {
    try {
      if (v) mem.set(k.slice(PRE.length), JSON.parse(v));
    } catch {}
  }
}
export const read = <T,>(name: string) => mem.get(name) as T | undefined;
export function write(name: string, value: unknown) {
  if (value === undefined) {
    mem.delete(name);
    void AsyncStorage.removeItem(PRE + name);
  } else {
    mem.set(name, value);
    void AsyncStorage.setItem(PRE + name, JSON.stringify(value)).catch(() => {});
  }
  tell();
}

let online = true;
NetInfo.addEventListener((s) => {
  const now = s.isConnected !== false;
  if (now !== online) {
    online = now;
    tell();
  }
});
export const useOnline = () => useSyncExternalStore(subscribe, () => online);

export type SavedCity = { key: string; name: string };
const none: never[] = [];
export const useSavedCities = () => useSyncExternalStore(subscribe, () => read<SavedCity[]>("cities") ?? none);
export const isSaved = (key?: string) => (read<SavedCity[]>("cities") ?? none).some((c) => c.key === key);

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
  person++;
  for (const k of [...mem.keys()]) if (/^(me$|trip:|trips$|later$|owner$|firstName$)/.test(k)) write(k, undefined);
}
/** Someone else signing in on this phone must not find the last person's things. */
export function belongsTo(id: string) {
  if (read("owner") === id) return;
  forgetPerson();
  write("owner", id);
}

// Any style built on the same tiles fills the same store, so our own map finds them there.
const STYLE = "https://tiles.openfreemap.org/styles/positron";
export async function saveCity(data: { city: Doc<"cities">; places: Doc<"places">[] }, onStep: (share: number) => void) {
  const { city, places } = data;
  if (city.lat === undefined || city.lng === undefined) throw new Error("Uncaught Error: This city has no position yet. Try again in a moment.");
  const dLat = 7 / 110.5;
  const dLng = dLat / Math.cos((city.lat * Math.PI) / 180);
  await dropPack(city.key);
  await new Promise<void>((done, fail) => {
    // Nothing arriving for this long means the connection is gone.
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fail(new Error("Uncaught Error: The map stopped arriving. Check your connection and try again.")), 40_000);
    };
    wait();
    OfflineManager.createPack(
      { mapStyle: STYLE, bounds: [city.lng! - dLng, city.lat! - dLat, city.lng! + dLng, city.lat! + dLat], minZoom: 5, maxZoom: 14, metadata: { city: city.key } },
      (_, status) => {
        wait();
        onStep(Math.min(0.9, (status.percentage / 100) * 0.9));
        if (status.state === "complete") {
          clearTimeout(timer);
          done();
        }
      },
      () => {},
    ).catch(fail);
  });
  const photos = [city.photo, ...places.map((p) => p.photo)].flatMap((p) => (p ? [thumb(p.url), thumb(p.url, 500), p.url] : []));
  // A missing photo only shows a toy.
  await Image.prefetch(photos, "disk").catch(() => false);
  onStep(1);
  write(`city:${city.key}`, data);
  write("cities", [...(read<SavedCity[]>("cities") ?? []).filter((c) => c.key !== city.key), { key: city.key, name: city.name }]);
}
async function dropPack(key: string) {
  for (const pack of await OfflineManager.getPacks()) if ((pack.metadata as { city?: string })?.city === key) await OfflineManager.deletePack(pack.id);
}
export async function dropCity(key: string) {
  write("cities", (read<SavedCity[]>("cities") ?? []).filter((c) => c.key !== key));
  write(`city:${key}`, undefined);
  await dropPack(key).catch(() => {});
}

export type Later = { tripId: Id<"trips">; questId: Id<"quests">; name: string; lat?: number; lng?: number; day: string };
export const useWaiting = () => useSyncExternalStore(subscribe, () => read<Later[]>("later") ?? (none as Later[]));
const waiting = () => read<Later[]>("later") ?? [];
export const checkInLater = (c: Later) => write("later", [...waiting().filter((w) => w.questId !== c.questId), c]);
export const sentLater = (c: Later) => write("later", waiting().filter((w) => w.questId !== c.questId));
