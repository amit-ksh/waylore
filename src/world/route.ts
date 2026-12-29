import { useQuery } from "@tanstack/react-query";
import { useConvexAction } from "@convex-dev/react-query";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../convex/_generated/api";
import { metres } from "../../convex/lib/geo";
import type { Position } from "../lib";
import { useSession } from "../session";

export type Route = NonNullable<FunctionReturnType<typeof api.routes.between>>;
export type Mode = "walk" | "bicycle" | "drive";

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

/** Where someone is along a route: how far off it, what is left, and which step comes next. */
export function along(route: Route, at: Position) {
  const { line } = route;
  const point = (i: number) => ({ lng: line[i * 2], lat: line[i * 2 + 1] });
  const n = line.length / 2;
  let off = Infinity;
  let walked = 0;
  let here = 0;
  for (let i = 0; i < n; i++) {
    if (i) walked += metres(point(i - 1), point(i));
    const d = metres(at, point(i));
    if (d < off) {
      off = d;
      here = walked;
    }
  }
  // The thinned line is a little shorter than the real one, so share the difference out.
  const done = walked ? (here / walked) * route.metres : 0;
  let start = 0;
  let step = route.steps.length - 1;
  for (let i = 0; i < route.steps.length; i++) {
    start += route.steps[i].metres;
    if (start > done + 8) {
      step = i;
      break;
    }
  }
  const next = route.steps[step + 1] ?? route.steps[step];
  return { off, left: Math.max(0, route.metres - done), share: walked ? here / walked : 0, step: route.steps[step], next, toNext: Math.max(0, start - done) };
}
