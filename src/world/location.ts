import { useSyncExternalStore } from "react";
import type { Position } from "../lib";

// One watcher for the whole app. The position stays in this browser, except when a route or check-in needs it.
let here: Position | null = null;
let refused = false;
let watch: number | undefined;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

/** Starts following the traveller. Resolves with the first position, or null when it is refused or slow. */
export function followMe(): Promise<Position | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  if (here) return Promise.resolve(here);
  return new Promise((done) => {
    const slow = setTimeout(() => done(here), 9000);
    if (watch !== undefined) navigator.geolocation.clearWatch(watch);
    watch = navigator.geolocation.watchPosition(
      (p) => {
        here = { lat: p.coords.latitude, lng: p.coords.longitude };
        refused = false;
        clearTimeout(slow);
        done(here);
        tell();
      },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) {
          refused = true;
          watch = undefined;
          tell();
        }
        clearTimeout(slow);
        done(here);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 },
    );
  });
}

/** Follows without asking, but only when the traveller has already said yes. */
export async function followIfAllowed() {
  try {
    const state = await navigator.permissions.query({ name: "geolocation" });
    if (state.state === "granted") void followMe();
  } catch {}
}

export const useHere = () => useSyncExternalStore(subscribe, () => here);
export const useRefused = () => useSyncExternalStore(subscribe, () => refused);
