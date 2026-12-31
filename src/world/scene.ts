import { useEffect, useSyncExternalStore } from "react";
import type { Kind, Picture } from "../ui";

export type Pin = {
  id: string;
  lat: number;
  lng: number;
  name: string;
  kind: Kind | "city";
  photo?: Picture;
  /** Shown in place of the picture: the order on the main quest. */
  number?: number;
  taken?: boolean;
  done?: boolean;
  /** Higher stays large when pins crowd together. */
  rank: number;
};

/** What the one map behind every screen should show. */
export type Scene = {
  /** null is the whole globe. */
  place: { key: string; lat: number; lng: number; reach?: number } | null;
  pins: Pin[];
  selected?: string;
  onPick?: (id: string) => void;
  /** [lng, lat] pairs in one flat list. */
  line?: number[];
  /** Set while travelling to a stop: the camera follows, and the check-in circle shows. */
  target?: { lat: number; lng: number; radius: number };
  /** Friends sharing where they are. */
  crew?: { id: string; name: string; lat: number; lng: number }[];
};

type Inset = { left: number; bottom: number; top: number };
let scene: Scene = { place: null, pins: [] };
let inset: Inset = { left: 0, bottom: 0, top: 0 };
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

/** Puts a scene on the map while the calling screen is open. */
export function useScene(next: Scene, deps: unknown[]) {
  useEffect(() => {
    scene = next;
    tell();
  }, deps);
}
export const useSceneNow = () => useSyncExternalStore(subscribe, () => scene);

/** How much of the map the panels cover, so the camera centres what can be seen. */
export function setInset(next: Partial<Inset>) {
  const merged = { ...inset, ...next };
  if (merged.left === inset.left && merged.bottom === inset.bottom && merged.top === inset.top) return;
  inset = merged;
  tell();
}
export const useInset = () => useSyncExternalStore(subscribe, () => inset);
