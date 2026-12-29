import * as Location from "expo-location";
import { useSyncExternalStore } from "react";
import type { Position } from "../../../shared/play";

// One watcher for the whole app. The position stays on this phone, except for a route, a check-in or sharing.
let here: Position | null = null;
let refused = false;
let watch: Promise<Location.LocationSubscription> | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

async function start(done?: (p: Position) => void) {
  watch ??= Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 2500, distanceInterval: 3 }, (p) => {
    here = { lat: p.coords.latitude, lng: p.coords.longitude };
    tell();
  });
  await watch;
  const last = await Location.getLastKnownPositionAsync({ maxAge: 60_000 });
  if (!here && last) {
    here = { lat: last.coords.latitude, lng: last.coords.longitude };
    tell();
  }
  if (here) return done?.(here);
  const stop = subscribe(() => {
    if (here) {
      stop();
      done?.(here);
    }
  });
}
/** Starts following the traveller. Resolves with the first position, or null when it is refused or slow. */
export async function followMe(): Promise<Position | null> {
  if (here) return here;
  const { granted } = await Location.requestForegroundPermissionsAsync();
  refused = !granted;
  tell();
  if (!granted) return null;
  return await new Promise((done) => {
    const slow = setTimeout(() => done(here), 9000);
    start((p) => {
      clearTimeout(slow);
      done(p);
    }).catch(() => {
      watch = null;
      clearTimeout(slow);
      done(here);
    });
  });
}
/** Follows without asking, but only when the traveller has already said yes. */
export async function followIfAllowed() {
  const { granted } = await Location.getForegroundPermissionsAsync();
  if (granted) await start().catch(() => (watch = null));
}
export const useHere = () => useSyncExternalStore(subscribe, () => here);
export const useRefused = () => useSyncExternalStore(subscribe, () => refused);
