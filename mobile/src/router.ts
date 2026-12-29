import { useEffect, useRef, useSyncExternalStore } from "react";
import { BackHandler } from "react-native";

// One map stays behind every screen, so screens are only addresses, as on the website.
export type Place = { path: string; query: Record<string, string> };
let stack: string[] = ["/"];
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export function go(to: string, replace = false) {
  if (stack.at(-1) === to) return;
  stack = to === "/" ? ["/"] : replace ? [...stack.slice(0, -1), to] : [...stack, to].slice(-20);
  tell();
}
export function useAddress(): Place {
  const at = useSyncExternalStore(subscribe, () => stack.at(-1)!);
  const [path, search = ""] = at.split("?");
  return { path, query: Object.fromEntries(search.split("&").filter(Boolean).map((p) => p.split("=").map(decodeURIComponent) as [string, string])) };
}

// Whoever asked last handles the back button first, such as an open place over a city.
const handlers: (() => void)[] = [];
export function useBack(handler: (() => void) | null) {
  const now = useRef(handler);
  now.current = handler;
  const on = Boolean(handler);
  useEffect(() => {
    if (!on) return;
    const run = () => now.current?.();
    handlers.push(run);
    return () => void handlers.splice(handlers.indexOf(run), 1);
  }, [on]);
}
export function useBackButton() {
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      const top = handlers.at(-1);
      if (top) top();
      else if (stack.length > 1) {
        stack = stack.slice(0, -1);
        tell();
      } else return false;
      return true;
    });
    return () => sub.remove();
  }, []);
}
