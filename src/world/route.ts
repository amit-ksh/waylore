import { useQuery } from "@tanstack/react-query";
import { useConvexAction } from "@convex-dev/react-query";
import type { Mode } from "../../shared/play";
import { api } from "../../convex/_generated/api";
import type { Position } from "../lib";
import { useSession } from "../session";

export { along, type Mode, type Route } from "../../shared/play";

/** One day's stops in order: the way from each to the next, and the line to draw. Null stops the asking. */
export function useDay(stops: (Position | null)[] | null) {
  const session = useSession();
  const day = useConvexAction(api.routes.day);
  const at = (stops ?? []).filter((s) => s !== null).map(({ lat, lng }) => ({ lat, lng }));
  return useQuery({
    queryKey: ["day", ...at.map((s) => `${s.lat},${s.lng}`)],
    queryFn: () => day({ ...session.auth, stops: at }),
    enabled: session.ready && stops !== null && at.length > 1,
    staleTime: Infinity,
    retry: 1,
  });
}

/** A route along real streets, from the traveller when `from` is given, or joining the stops when it is not. */
export function useRoute(stops: Position[], mode: Mode, from?: Position | null) {
  const session = useSession();
  const between = useConvexAction(api.routes.between);
  return useQuery({
    queryKey: ["route", mode, from ?? "stops", ...stops.map((s) => `${s.lat},${s.lng}`)],
    queryFn: () => between({ ...session.auth, from: from ?? undefined, stops: stops.map(({ lat, lng }) => ({ lat, lng })), mode }),
    enabled: session.ready && from !== null && stops.length > (from ? 0 : 1),
    staleTime: Infinity,
    retry: 1,
  });
}
