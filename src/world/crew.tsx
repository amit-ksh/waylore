import { useEffect, useRef, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { metres } from "../../convex/lib/geo";
import { reason, type Position } from "../lib";
import { useSession } from "../session";
import { useToast } from "../ui";
import { followMe, useHere } from "./location";

// Which trip this device is sharing with. Kept outside the screens, so it goes on while looking elsewhere.
type Sharing = { tripId: Id<"trips">; until: number } | null;
let sharing: Sharing = null;
const listeners = new Set<() => void>();
const set = (s: Sharing) => {
  sharing = s;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const useNow = () => useSyncExternalStore(subscribe, () => sharing);

/** Sends this device's position while sharing: at most every 10 seconds, and only after really moving. */
export function Beacon() {
  const session = useSession();
  const here = useHere();
  const now = useNow();
  const share = useConvexMutation(api.crew.share);
  const sent = useRef<{ at: number; where: Position } | null>(null);
  useEffect(() => {
    if (!now || !here || !session.ready) return;
    const last = sent.current;
    if (last && metres(last.where, here) < 12) return;
    const send = () => {
      sent.current = { at: Date.now(), where: here };
      share({ ...session.auth, tripId: now.tripId, ...here, start: false }).then((until) => until === null && set(null), () => {});
    };
    const timer = setTimeout(send, last ? Math.max(0, 10_000 - (Date.now() - last.at)) : 0);
    return () => clearTimeout(timer);
  }, [now, here, session.ready]);
  useEffect(() => {
    if (!now) return;
    const timer = setTimeout(() => set(null), Math.max(0, now.until - Date.now()));
    return () => clearTimeout(timer);
  }, [now]);
  return null;
}

export function useCrew(tripId: Id<"trips"> | undefined) {
  const session = useSession();
  const toast = useToast();
  const now = useNow();
  const share = useConvexMutation(api.crew.share);
  const stopSharing = useConvexMutation(api.crew.stop);
  const { data } = useQuery(convexQuery(api.crew.where, tripId && session.ready ? { ...session.auth, tripId } : "skip"));
  // The server is the truth: after a reload, sharing that is still on there carries on here.
  const own = data?.find((c) => c.you);
  useEffect(() => {
    if (own && tripId && !sharing) {
      set({ tripId, until: own.until });
      void followMe();
    }
  }, [own?.until, tripId]);

  const start = async () => {
    const at = await followMe();
    if (!at) return toast({ text: "I can't see where you are. Allow location first." });
    try {
      const until = await share({ ...session.auth, tripId: tripId!, ...at, start: true });
      set({ tripId: tripId!, until: until! });
      toast({ text: "Your crew can see you for 2 hours" });
    } catch (e) {
      toast({ text: reason(e) });
    }
  };
  const stop = async () => {
    set(null);
    await stopSharing(session.auth).catch(() => toast({ text: "Could not stop yet. It ends by itself." }));
  };
  return { others: (data ?? []).filter((c) => !c.you), on: Boolean(now && now.tripId === tripId), start, stop };
}
