import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { visitsOf } from "./checkins";
import { challengesOf, isDay, streakOf } from "./lib/daily";
import { guest, viewer, viewerKey } from "./lib/viewer";

export const me = query({
  args: { guest },
  handler: async (ctx, args) => {
    const user = await viewer(ctx, args.guest);
    if (!user) return null;
    const trips = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", user._id)).take(100);
    return { name: user.name, points: trips.reduce((n, m) => n + m.points, 0) + (user.bonus ?? 0) };
  },
});

/** Today's challenges and the streak. The browser says which day it is, since a query may not read the clock. */
export const today = query({
  args: { guest, day: v.string() },
  handler: async (ctx, args) => {
    const user = await viewer(ctx, args.guest);
    if (!user || !isDay(args.day)) return null;
    const visits = await visitsOf(ctx, user._id);
    const days = visits.map((x) => x.day);
    return { streak: streakOf(days, args.day), playedToday: days.includes(args.day), challenges: challengesOf(args.day, visits) };
  },
});

/** Everything the passport shows, counted from real check-ins. */
export const passport = query({
  args: { guest },
  handler: async (ctx, args) => {
    const user = await viewer(ctx, args.guest);
    if (!user) return null;
    const checkins = await ctx.db.query("checkins").withIndex("by_user", (q) => q.eq("userId", user._id)).take(500);
    const count = { total: checkins.length, verified: 0, side: 0, photos: 0, sight: 0, food: 0, activity: 0, event: 0, finished: 0 };
    const trips = new Map<Id<"trips">, { trip: Doc<"trips"> | null; main: Set<Id<"quests">> }>();
    const cities = new Map<string, number>();
    for (const c of checkins) {
      const quest = await ctx.db.get("quests", c.questId);
      let known = trips.get(c.tripId);
      if (!known) trips.set(c.tripId, (known = { trip: await ctx.db.get("trips", c.tripId), main: new Set() }));
      if (!quest || !known.trip) continue;
      count[quest.stop.kind]++;
      if (c.method === "verified") count.verified++;
      if (c.photoId) count.photos++;
      if (quest.type === "side") count.side++;
      else known.main.add(quest._id);
      cities.set(known.trip.cityKey, (cities.get(known.trip.cityKey) ?? 0) + 1);
    }
    for (const [tripId, { main }] of trips) {
      const stops = (await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(80)).filter((q) => q.type === "main");
      if (stops.length && stops.every((q) => main.has(q._id))) count.finished++;
    }
    return {
      count,
      cities: await Promise.all(
        [...cities].map(async ([key, visits]) => {
          const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
          return { key, visits, name: city?.name ?? key, country: city?.country ?? "", photo: city?.photo };
        }),
      ),
    };
  },
});

/** Creates or renames the caller. */
export const save = mutation({
  args: { guest, name: v.string() },
  handler: async (ctx, args) => {
    const key = await viewerKey(ctx, args.guest);
    if (!key) throw new ConvexError("Sign in first");
    const name = args.name.trim().slice(0, 40) || "Traveller";
    const user = await ctx.db.query("users").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (user) await ctx.db.patch("users", user._id, { name });
    else await ctx.db.insert("users", { key, name });
    return name;
  },
});
