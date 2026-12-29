import { useQuery } from "@tanstack/react-query";
import { useConvexAction } from "@convex-dev/react-query";
import { api } from "../../../convex/_generated/api";
import type { Mode, Position } from "../../../shared/play";
import { useSession } from "../session";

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
