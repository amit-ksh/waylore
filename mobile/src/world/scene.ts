import { useEffect, useSyncExternalStore } from "react";
import type { Kind } from "../../../shared/play";
import type { Picture } from "../ui";

export type Pin = { id: string; lat: number; lng: number; name: string; kind: Kind | "city"; photo?: Picture; number?: number; taken?: boolean; done?: boolean; rank: number };
/** What the one map behind every screen should show. */
export type Scene = {
  /** null is the whole globe. */
  place: { key: string; lat: number; lng: number; reach?: number } | null;
  pins: Pin[];
  selected?: string;
  onPick?: (id: string) => void;
  line?: number[];
  target?: { lat: number; lng: number; radius: number };
  crew?: { id: string; name: string; lat: number; lng: number }[];
};
type Inset = { bottom: number; top: number };
let scene: Scene = { place: null, pins: [] };
let inset: Inset = { bottom: 0, top: 0 };
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export function useScene(next: Scene, deps: unknown[]) {
  useEffect(() => {
    scene = next;
    tell();
  }, deps);
}
export const useSceneNow = () => useSyncExternalStore(subscribe, () => scene);
export function setInset(next: Partial<Inset>) {
  const merged = { ...inset, ...next };
  if (Math.abs(merged.bottom - inset.bottom) < 1 && Math.abs(merged.top - inset.top) < 1) return;
  inset = merged;
  tell();
}
export const useInset = () => useSyncExternalStore(subscribe, () => inset);

export type MapTools = { tilt: () => boolean; findMe: () => Promise<boolean> };
let tools: MapTools | null = null;
export const setMapTools = (t: MapTools | null) => (tools = t);
export const mapTools = () => tools;
