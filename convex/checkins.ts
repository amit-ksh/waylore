import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { CHECKIN_METRES, metres } from "./lib/geo";
import { guest, requireMember } from "./lib/viewer";

export const POINTS = { main: { verified: 100, visited: 30 }, side: { verified: 40, visited: 10 } };

export const uploadUrl = mutation({
  args: { guest, tripId: v.id("trips") },
  handler: async (ctx, args) => {
    await requireMember(ctx, args.tripId, args.guest);
    return await ctx.storage.generateUploadUrl();
  },
});

export const checkIn = mutation({
  args: {
    guest,
    tripId: v.id("trips"),
    questId: v.id("quests"),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    photoId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const { user, member } = await requireMember(ctx, args.tripId, args.guest);
    const quest = await ctx.db.get("quests", args.questId);
    if (!quest || quest.tripId !== args.tripId) throw new Error("That quest is gone");
    const old = await ctx.db.query("checkins").withIndex("by_quest_user", (q) => q.eq("questId", args.questId).eq("userId", user._id)).unique();
    const method = metres({ lat: args.lat, lng: args.lng }, quest.stop) <= CHECKIN_METRES ? "verified" : "visited";
    const points = POINTS[quest.type][method];
    if (old) {
      // Arriving later upgrades "visited" to "verified"; nothing is counted twice.
      if (old.method === "verified" || method === "visited") {
        if (args.photoId && !old.photoId) await ctx.db.patch("checkins", old._id, { photoId: args.photoId });
        else if (args.photoId) await ctx.storage.delete(args.photoId);
        return { method: old.method, gained: 0 };
      }
      if (args.photoId && old.photoId) await ctx.storage.delete(old.photoId);
      await ctx.db.patch("checkins", old._id, { method, points, photoId: args.photoId ?? old.photoId });
      await ctx.db.patch("members", member._id, { points: member.points + points - old.points });
      return { method, gained: points - old.points };
    }
    await ctx.db.insert("checkins", { tripId: args.tripId, questId: args.questId, userId: user._id, method, points, photoId: args.photoId });
    await ctx.db.patch("members", member._id, { points: member.points + points });
    return { method, gained: points };
  },
});

export const removePhoto = mutation({
  args: { guest, tripId: v.id("trips"), checkinId: v.id("checkins") },
  handler: async (ctx, args) => {
    const { user } = await requireMember(ctx, args.tripId, args.guest);
    const row = await ctx.db.get("checkins", args.checkinId);
    if (!row || row.userId !== user._id || !row.photoId) return;
    await ctx.storage.delete(row.photoId);
    await ctx.db.patch("checkins", row._id, { photoId: undefined });
  },
});
