import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { guest, requireMember, requireViewer, viewer } from "./lib/viewer";

/** Sharing ends by itself after this long. */
const SHARE_FOR = 2 * 60 * 60 * 1000;

/** Puts the caller on their crew's map, or moves them. Only the latest position is kept, never a trail. */
export const share = mutation({
  args: { guest, tripId: v.id("trips"), lat: v.number(), lng: v.number(), start: v.boolean() },
  handler: async (ctx, args) => {
    const { user } = await requireMember(ctx, args.tripId, args.guest);
    if (!(Math.abs(args.lat) <= 90 && Math.abs(args.lng) <= 180)) throw new ConvexError("That is not a position");
    const at = { lat: args.lat, lng: args.lng, seenAt: Date.now() };
    const old = await ctx.db.query("positions").withIndex("by_user", (q) => q.eq("userId", user._id)).unique();
    if (old && old.tripId === args.tripId && !args.start) {
      await ctx.db.patch("positions", old._id, at);
      return old.until;
    }
    // Only "start" may begin sharing, so a late update cannot bring back someone who has stopped.
    if (!args.start) return null;
    if (old) await ctx.db.delete("positions", old._id);
    const until = Date.now() + SHARE_FOR;
    const id = await ctx.db.insert("positions", { tripId: args.tripId, userId: user._id, until, ...at });
    await ctx.scheduler.runAfter(SHARE_FOR, internal.crew.expire, { id });
    return until;
  },
});

export const expire = internalMutation({
  args: { id: v.id("positions") },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get("positions", id)) await ctx.db.delete("positions", id);
  },
});

export const stop = mutation({
  args: { guest },
  handler: async (ctx, args) => {
    const user = await requireViewer(ctx, args.guest);
    const row = await ctx.db.query("positions").withIndex("by_user", (q) => q.eq("userId", user._id)).unique();
    if (row) await ctx.db.delete("positions", row._id);
  },
});

/** Crew members who are sharing with this trip right now. Others get an empty list. */
export const where = query({
  args: { guest, tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const user = await viewer(ctx, args.guest);
    const member = user && (await ctx.db.query("members").withIndex("by_trip_user", (q) => q.eq("tripId", args.tripId).eq("userId", user._id)).unique());
    if (!member) return [];
    const rows = await ctx.db.query("positions").withIndex("by_trip", (q) => q.eq("tripId", args.tripId)).take(20);
    return await Promise.all(
      rows.map(async (r) => ({ id: r.userId, name: (await ctx.db.get("users", r.userId))?.name ?? "Traveller", lat: r.lat, lng: r.lng, seenAt: r.seenAt, until: r.until, you: r.userId === user._id })),
    );
  },
});
