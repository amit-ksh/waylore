import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import { challengesOf, streakOf, trustedDay, type Visit } from "./lib/daily";
import { away, checkinArea, metres } from "./lib/geo";
import { guest, requireMember } from "./lib/viewer";

/** Full points at the place itself; fewer when it has no pin and being in the city has to do. */
export const POINTS = { main: { verified: 100, visited: 30 }, side: { verified: 40, visited: 10 } };

/** This person's latest check-ins, as the daily rules need them. */
export async function visitsOf(ctx: QueryCtx, userId: Id<"users">): Promise<Visit[]> {
  const rows = await ctx.db.query("checkins").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").take(300);
  return await Promise.all(
    rows.map(async (c) => ({
      day: c.day ?? new Date(c._creationTime).toISOString().slice(0, 10),
      kind: (await ctx.db.get("quests", c.questId))?.stop.kind ?? "",
      near: c.method === "verified",
      photo: Boolean(c.photoId),
    })),
  );
}

/** Pays for any daily challenge this check-in has finished, once each. */
async function payDailies(ctx: MutationCtx, userId: Id<"users">, day: string) {
  const visits = await visitsOf(ctx, userId);
  const paid = await ctx.db.query("dailies").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("day", day)).take(10);
  const won = challengesOf(day, visits).filter((c) => c.have >= c.need && !paid.some((p) => p.challenge === c.id));
  for (const c of won) await ctx.db.insert("dailies", { userId, day, challenge: c.id, xp: c.xp });
  if (won.length) {
    const user = (await ctx.db.get("users", userId))!;
    await ctx.db.patch("users", userId, { bonus: (user.bonus ?? 0) + won.reduce((n, c) => n + c.xp, 0) });
  }
  return { dailies: won.map(({ id, name, xp, toy }) => ({ id, name, xp, toy })), streak: streakOf(visits.map((v) => v.day), day) };
}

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
    day: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user, member } = await requireMember(ctx, args.tripId, args.guest);
    const quest = await ctx.db.get("quests", args.questId);
    if (!quest || quest.tripId !== args.tripId) throw new ConvexError("That quest is gone");
    const old = await ctx.db.query("checkins").withIndex("by_quest_user", (q) => q.eq("questId", args.questId).eq("userId", user._id)).unique();
    const trip = (await ctx.db.get("trips", args.tripId))!;
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", trip.cityKey)).unique();
    const area = checkinArea(quest.stop, city);
    const gap = area ? metres({ lat: args.lat, lng: args.lng }, area) : Infinity;
    const there = area !== null && gap <= area.radius;
    // Only someone who is there can finish a quest. A photo may still follow once they have walked on.
    if (!there && !old) {
      if (!Number.isFinite(gap)) throw new ConvexError(`Turn on location to check in, so I can see you made it to ${quest.stop.name}`);
      if (!area!.pinned) throw new ConvexError(`You can check in here once you're in ${city!.name}`);
      throw new ConvexError(`Get within ${away(area!.radius)} of ${quest.stop.name} to check in. You're ${away(gap)} from it.`);
    }
    const method = there && area.pinned ? "verified" : "visited";
    const points = POINTS[quest.type][method];
    const day = trustedDay(args.day, Date.now());
    const settle = async (gained: number, as: typeof method) => ({ method: as, gained, ...(await payDailies(ctx, user._id, day)) });
    if (old) {
      // Before being there was a must, a quest could be marked from afar. Arriving later upgrades "visited" to "verified"; nothing is counted twice.
      if (old.method === "verified" || method === "visited") {
        if (args.photoId && !old.photoId) await ctx.db.patch("checkins", old._id, { photoId: args.photoId });
        else if (args.photoId) await ctx.storage.delete(args.photoId);
        return await settle(0, old.method);
      }
      if (args.photoId && old.photoId) await ctx.storage.delete(old.photoId);
      await ctx.db.patch("checkins", old._id, { method, points, photoId: args.photoId ?? old.photoId });
      await ctx.db.patch("members", member._id, { points: member.points + points - old.points });
      return await settle(points - old.points, method);
    }
    await ctx.db.insert("checkins", { tripId: args.tripId, questId: args.questId, userId: user._id, method, points, photoId: args.photoId, day });
    await ctx.db.patch("members", member._id, { points: member.points + points });
    return await settle(points, method);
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
