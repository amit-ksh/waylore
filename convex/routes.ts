import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation } from "./_generated/server";
import { mode } from "./external";
import { routeCache } from "./lib/caches";
import { drivingTime, metres } from "./lib/geo";
import { limits } from "./lib/queue";
import { routeAlong, type Route } from "./lib/services";
import { guest, requireViewer } from "./lib/viewer";

const FURTHEST = { walk: 30_000, bicycle: 60_000, drive: 200_000 };

export const allow = internalMutation({
  args: { guest },
  handler: async (ctx, args) => {
    await requireViewer(ctx, args.guest);
    if (!(await limits.limit(ctx, "route")).ok) throw new ConvexError("Routes are full for today");
  },
});

/**
 * A route along real streets. With `from`, it starts where the traveller is: that position is used
 * for this one request and is neither stored nor logged. Without it, the route joins stops and is cached.
 */
export const between = action({
  args: { guest, from: v.optional(v.object({ lat: v.number(), lng: v.number() })), stops: v.array(v.object({ lat: v.number(), lng: v.number() })), mode },
  handler: async (ctx, args): Promise<Route | null> => {
    const points = args.from ? [args.from, ...args.stops] : args.stops;
    if (points.length < 2 || points.length > 12) return null;
    let far = 0;
    for (let i = 1; i < points.length; i++) far += metres(points[i - 1], points[i]);
    if (far > FURTHEST[args.mode]) return null;
    await ctx.runMutation(internal.routes.allow, { guest: args.guest });
    return args.from ? await routeAlong(points, args.mode) : await routeCache.fetch(ctx, { points, mode: args.mode });
  },
});

/** Close enough that most people would walk. */
const STROLL = 1600;
export type Leg = { mode: "walk" | "drive"; metres: number; seconds: number };

/** One day's stops in order: how to get from each to the next, and the line to draw. One count against the ceiling. */
export const day = action({
  args: { guest, stops: v.array(v.object({ lat: v.number(), lng: v.number() })) },
  handler: async (ctx, args): Promise<{ legs: (Leg | null)[]; line: number[] }> => {
    const { stops } = args;
    if (stops.length < 2 || stops.length > 12) return { legs: [], line: [] };
    await ctx.runMutation(internal.routes.allow, { guest: args.guest });
    const found = await Promise.all(
      stops.slice(1).map(async (to, i): Promise<(Leg & { line: number[] }) | null> => {
        const from = stops[i];
        const gap = metres(from, to);
        const best = gap <= STROLL ? "walk" : "drive";
        if (gap > FURTHEST.drive) return null;
        for (const mode of best === "walk" ? (["walk", "drive"] as const) : (["drive"] as const)) {
          const route = await routeCache.fetch(ctx, { points: [from, to], mode });
          if (route) return { mode, metres: route.metres, seconds: mode === "drive" ? drivingTime(route.metres, route.seconds) : route.seconds, line: route.line };
        }
        return null;
      }),
    );
    return { legs: found.map((l) => l && { mode: l.mode, metres: l.metres, seconds: l.seconds }), line: found.flatMap((l) => l?.line ?? []) };
  },
});
