import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { alternatives, daysOf, rearrange, toStop } from "./lib/planner";
import { searchPool } from "./lib/queue";
import { guest, requireMember, requireViewer, viewer } from "./lib/viewer";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const checkDates = (start: string, end: string) => {
  if (!DATE.test(start) || !DATE.test(end) || end < start) throw new ConvexError("Pick valid dates");
};

async function findEvents(ctx: MutationCtx, city: Doc<"cities">, start: string, end: string) {
  if (city.researched) await searchPool.enqueueAction(ctx, internal.pipeline.loadEvents, { cityKey: city.key, city: city.name, start, end });
}
const code = () => crypto.randomUUID().replace(/-/g, "");

export const mine = query({
  args: { guest },
  handler: async (ctx, args) => {
    const user = await viewer(ctx, args.guest);
    if (!user) return [];
    const members = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", user._id)).order("desc").take(20);
    const trips = await Promise.all(members.map((m) => ctx.db.get("trips", m.tripId)));
    return await Promise.all(
      trips.flatMap((t) => (t ? [t] : [])).map(async (t) => {
        const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", t.cityKey)).unique();
        const quests = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", t._id)).take(80);
        const done = await ctx.db.query("checkins").withIndex("by_trip", (q) => q.eq("tripId", t._id)).take(500);
        return {
          _id: t._id,
          name: t.name,
          cityKey: t.cityKey,
          startDate: t.startDate,
          endDate: t.endDate,
          status: t.status,
          roam: t.roam ?? false,
          photo: city?.photo,
          lat: city?.lat,
          lng: city?.lng,
          quests: quests.length,
          done: done.filter((c) => c.userId === user._id).length,
        };
      }),
    );
  },
});

export const create = mutation({
  args: { guest, cityKey: v.string(), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, args) => {
    const user = await requireViewer(ctx, args.guest);
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", args.cityKey)).unique();
    if (!city) throw new ConvexError("Search the city first");
    checkDates(args.startDate, args.endDate);
    const tripId = await ctx.db.insert("trips", {
      name: `${city.name} trip`,
      cityKey: city.key,
      startDate: args.startDate,
      endDate: args.endDate,
      inviteCode: code(),
      status: "planning",
      building: false,
    });
    await ctx.db.insert("members", { tripId, userId: user._id, role: "organiser", points: 0 });
    await findEvents(ctx, city, args.startDate, args.endDate);
    return tripId;
  },
});

/** Shown before joining, so only the name and city are exposed. */
export const invite = query({
  args: { inviteCode: v.string() },
  handler: async (ctx, { inviteCode }) => {
    const trip = await ctx.db.query("trips").withIndex("by_inviteCode", (q) => q.eq("inviteCode", inviteCode)).unique();
    if (!trip) return null;
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", trip.cityKey)).unique();
    return { name: trip.name, startDate: trip.startDate, endDate: trip.endDate, photo: city?.photo };
  },
});

export const join = mutation({
  args: { guest, inviteCode: v.string() },
  handler: async (ctx, args) => {
    const user = await requireViewer(ctx, args.guest);
    const trip = await ctx.db.query("trips").withIndex("by_inviteCode", (q) => q.eq("inviteCode", args.inviteCode)).unique();
    if (!trip) throw new ConvexError("This invite link no longer works");
    const members = await ctx.db.query("members").withIndex("by_trip_user", (q) => q.eq("tripId", trip._id)).take(21);
    if (members.some((m) => m.userId === user._id)) return trip._id;
    if (members.length >= 20) throw new ConvexError("This trip is full");
    await ctx.db.insert("members", { tripId: trip._id, userId: user._id, role: "friend", points: 0 });
    return trip._id;
  },
});

export const resetInvite = mutation({
  args: { guest, tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const { member } = await requireMember(ctx, args.tripId, args.guest);
    if (member.role !== "organiser") throw new ConvexError("Only the organiser can reset the link");
    await ctx.db.patch("trips", args.tripId, { inviteCode: code() });
  },
});

export const get = query({
  args: { guest, tripId: v.string() },
  handler: async (ctx, args) => {
    const tripId = ctx.db.normalizeId("trips", args.tripId);
    const user = await viewer(ctx, args.guest);
    if (!tripId || !user) return null;
    const trip = await ctx.db.get("trips", tripId);
    const members = await ctx.db.query("members").withIndex("by_trip_user", (q) => q.eq("tripId", tripId)).take(20);
    const me = members.find((m) => m.userId === user._id);
    if (!trip || !me) return null;
    // Organiser first, then in the order people joined.
    members.sort((a, b) => Number(b.role === "organiser") - Number(a.role === "organiser") || a._creationTime - b._creationTime);

    const prefs = await ctx.db.query("preferences").withIndex("by_trip_user", (q) => q.eq("tripId", tripId)).take(20);
    const hearts = await ctx.db.query("hearts").withIndex("by_trip_place", (q) => q.eq("tripId", tripId)).take(500);
    const plans = await ctx.db.query("plans").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(5);
    const votes = await ctx.db.query("votes").withIndex("by_trip_user", (q) => q.eq("tripId", tripId)).take(20);
    const quests = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(80);
    const checkins = await ctx.db.query("checkins").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(500);

    const names = new Map<Id<"users">, string>();
    for (const m of members) names.set(m.userId, (await ctx.db.get("users", m.userId))?.name ?? "Traveller");

    const own = prefs.find((p) => p.userId === user._id);
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", trip.cityKey)).unique();
    return {
      trip,
      city: { name: city?.name ?? trip.cityKey, photo: city?.photo, currency: city?.currency, researched: city?.researched ?? false, lat: city?.lat, lng: city?.lng, reach: city?.reach },
      me: { role: me.role, points: me.points },
      // Budgets are never returned. Others see that someone answered; food needs appear only as one combined list.
      members: members.map((m) => ({
        id: m.userId,
        name: names.get(m.userId)!,
        role: m.role,
        points: m.points,
        answered: prefs.some((p) => p.userId === m.userId),
        you: m.userId === user._id,
      })),
      foodNeeds: [...new Set(prefs.map((p) => p.foodNeeds.trim()).filter(Boolean))],
      mine: own ? { interests: own.interests, pace: own.pace, foodNeeds: own.foodNeeds, dailyLimit: own.dailyLimit } : null,
      hearts: hearts.map((h) => ({ externalId: h.externalId, yours: h.userId === user._id })),
      plans: plans.map((p) => ({
        ...p,
        votes: votes.filter((x) => x.planId === p._id).length,
        yours: votes.some((x) => x.planId === p._id && x.userId === user._id),
      })),
      quests: await Promise.all(
        quests.map(async (q) => ({
          ...q,
          checkins: await Promise.all(
            checkins
              .filter((c) => c.questId === q._id)
              .map(async (c) => ({
                name: names.get(c.userId) ?? "Traveller",
                yours: c.userId === user._id,
                method: c.method,
                points: c.points,
                photo: c.photoId ? await ctx.storage.getUrl(c.photoId) : null,
                id: c._id,
              })),
          ),
        })),
      ),
    };
  },
});

export const heart = mutation({
  args: { guest, tripId: v.id("trips"), externalId: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireMember(ctx, args.tripId, args.guest);
    const old = await ctx.db
      .query("hearts")
      .withIndex("by_trip_place", (q) => q.eq("tripId", args.tripId).eq("externalId", args.externalId).eq("userId", user._id))
      .unique();
    if (old) await ctx.db.delete("hearts", old._id);
    else await ctx.db.insert("hearts", { tripId: args.tripId, userId: user._id, externalId: args.externalId.slice(0, 200) });
  },
});

export async function nextOrder(ctx: MutationCtx, tripId: Id<"trips">) {
  const last = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", tripId)).order("desc").first();
  return (last?.order ?? 0) + 1;
}

export const addQuest = mutation({
  args: { guest, tripId: v.id("trips"), type: v.union(v.literal("main"), v.literal("side")), externalId: v.string() },
  handler: async (ctx, args) => {
    await requireMember(ctx, args.tripId, args.guest);
    const trip = await ctx.db.get("trips", args.tripId);
    const place = await ctx.db
      .query("places")
      .withIndex("by_city", (q) => q.eq("cityKey", trip!.cityKey).eq("externalId", args.externalId))
      .first();
    if (!place) throw new ConvexError("That place is no longer listed");
    const quests = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", args.tripId)).take(80);
    if (quests.some((q) => q.stop.externalId === args.externalId)) return;
    if (quests.length >= 60) throw new ConvexError("This trip has enough stops");
    await ctx.db.insert("quests", { tripId: args.tripId, type: args.type, day: 1, order: await nextOrder(ctx, args.tripId), stop: toStop(place) });
  },
});

/**
 * Takes a side quest straight from the map. It joins the newest trip this person has in the city,
 * or starts a free-roaming one, so nobody has to plan before they can play.
 */
export const accept = mutation({
  args: { guest, cityKey: v.string(), externalId: v.string() },
  handler: async (ctx, args) => {
    const user = await requireViewer(ctx, args.guest);
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", args.cityKey)).unique();
    const place = await ctx.db
      .query("places")
      .withIndex("by_city", (q) => q.eq("cityKey", args.cityKey).eq("externalId", args.externalId))
      .first();
    if (!city || !place) throw new ConvexError("That place is no longer listed");
    let tripId: Id<"trips"> | undefined;
    for (const m of await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", user._id)).order("desc").take(30)) {
      if ((await ctx.db.get("trips", m.tripId))?.cityKey !== args.cityKey) continue;
      tripId = m.tripId;
      break;
    }
    if (!tripId) {
      const today = new Date().toISOString().slice(0, 10);
      tripId = await ctx.db.insert("trips", { name: `${city.name} adventure`, cityKey: city.key, startDate: today, endDate: today, inviteCode: code(), status: "active", building: false, roam: true });
      await ctx.db.insert("members", { tripId, userId: user._id, role: "organiser", points: 0 });
    }
    const quests = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(80);
    const have = quests.find((q) => q.stop.externalId === args.externalId);
    if (have) return { tripId, questId: have._id };
    if (quests.length >= 60) throw new ConvexError("This trip has enough stops");
    const questId = await ctx.db.insert("quests", { tripId, type: "side", day: 1, order: await nextOrder(ctx, tripId), stop: toStop(place) });
    return { tripId, questId };
  },
});

export const removeQuest = mutation({
  args: { guest, tripId: v.id("trips"), questId: v.id("quests") },
  handler: async (ctx, args) => {
    await requireMember(ctx, args.tripId, args.guest);
    const quest = await ctx.db.get("quests", args.questId);
    if (!quest || quest.tripId !== args.tripId) return;
    const visited = await ctx.db.query("checkins").withIndex("by_quest_user", (q) => q.eq("questId", args.questId)).first();
    if (visited) throw new ConvexError("Someone has already checked in here");
    await ctx.db.delete("quests", args.questId);
  },
});

/** Puts a stop on a day, at a position. A side quest given a day becomes part of the main quest. */
export const arrange = mutation({
  args: { guest, tripId: v.id("trips"), questId: v.id("quests"), day: v.number(), at: v.number() },
  handler: async (ctx, args) => {
    await requireMember(ctx, args.tripId, args.guest);
    const trip = (await ctx.db.get("trips", args.tripId))!;
    const quests = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", args.tripId)).take(80);
    const quest = quests.find((q) => q._id === args.questId);
    // Someone else may have removed it a moment ago.
    if (!quest) return;
    if (!Number.isInteger(args.day) || !Number.isInteger(args.at) || args.day < 1 || args.day > daysOf(trip.startDate, trip.endDate)) throw new ConvexError("That day is not part of the trip");
    const main = quests.filter((q) => q.type === "main" || q._id === quest._id).sort((a, b) => a.day - b.day || a.order - b.order);
    for (const [i, { id, day }] of rearrange(main.map((q) => ({ id: q._id, day: q.day })), quest._id, args.day, args.at).entries()) {
      const old = main.find((q) => q._id === id)!;
      if (old.day !== day || old.order !== i + 1 || old.type !== "main") await ctx.db.patch("quests", old._id, { day, order: i + 1, type: "main" });
    }
  },
});

/** Places of the same kind to have instead of a stop. */
export const similar = query({
  args: { guest, tripId: v.id("trips"), questId: v.id("quests") },
  handler: async (ctx, args) => {
    const user = await viewer(ctx, args.guest);
    const member = user && (await ctx.db.query("members").withIndex("by_trip_user", (q) => q.eq("tripId", args.tripId).eq("userId", user._id)).unique());
    const quest = member && (await ctx.db.get("quests", args.questId));
    if (!quest || quest.tripId !== args.tripId) return [];
    const trip = (await ctx.db.get("trips", args.tripId))!;
    const quests = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", args.tripId)).take(80);
    const places = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", trip.cityKey)).take(150);
    return alternatives(places, quest.stop, new Set(quests.map((q) => q.stop.externalId))).map(({ externalId, name, kind, photo, gap }) => ({ externalId, name, kind, photo, gap }));
  },
});

/** Puts another place where a stop was, on the same day and in the same order. */
export const swap = mutation({
  args: { guest, tripId: v.id("trips"), questId: v.id("quests"), externalId: v.string() },
  handler: async (ctx, args) => {
    await requireMember(ctx, args.tripId, args.guest);
    const trip = (await ctx.db.get("trips", args.tripId))!;
    const quests = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", args.tripId)).take(80);
    if (!quests.some((q) => q._id === args.questId)) return;
    if (quests.some((q) => q.stop.externalId === args.externalId)) throw new ConvexError("That place is already on the trip");
    const place = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", trip.cityKey).eq("externalId", args.externalId)).first();
    if (!place) throw new ConvexError("That place is no longer listed");
    if (await ctx.db.query("checkins").withIndex("by_quest_user", (q) => q.eq("questId", args.questId)).first()) throw new ConvexError("Someone has already checked in here");
    await ctx.db.patch("quests", args.questId, { stop: toStop(place) });
  },
});

/** New dates change how many days there are, so existing plans are cleared by reopening first. */
export const setDates = mutation({
  args: { guest, tripId: v.id("trips"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, args) => {
    const { member } = await requireMember(ctx, args.tripId, args.guest);
    if (member.role !== "organiser") throw new ConvexError("Only the organiser can change the dates");
    checkDates(args.startDate, args.endDate);
    const trip = (await ctx.db.get("trips", args.tripId))!;
    if (trip.status === "voting" || trip.building) throw new ConvexError("Start planning again before changing the dates");
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", trip.cityKey)).unique();
    // Giving a free-roaming adventure its dates turns it into a trip that can be planned.
    const planned = trip.roam ? { roam: undefined, status: "planning" as const, name: `${city?.name ?? trip.cityKey} trip` } : {};
    await ctx.db.patch("trips", args.tripId, { startDate: args.startDate, endDate: args.endDate, ...planned });
    if (trip.roam) {
      // Places saved but not yet visited are what this person wants in the plan.
      for (const q of await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", args.tripId)).take(80)) {
        const been = await ctx.db.query("checkins").withIndex("by_quest_user", (x) => x.eq("questId", q._id)).first();
        if (!been) await ctx.db.patch("quests", q._id, { type: "main" });
      }
    }
    if (city) await findEvents(ctx, city, args.startDate, args.endDate);
  },
});

/** Friends leave; the organiser deletes the trip for everyone, photos included. */
export const leave = mutation({
  args: { guest, tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const { user, member } = await requireMember(ctx, args.tripId, args.guest);
    const whole = member.role === "organiser";
    const { tripId } = args;
    const mine = (row: { userId: Id<"users"> }) => whole || row.userId === user._id;

    for (const p of await ctx.db.query("positions").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(30)) if (mine(p)) await ctx.db.delete("positions", p._id);

    for (const c of await ctx.db.query("checkins").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(1000)) {
      if (!mine(c)) continue;
      if (c.photoId) await ctx.storage.delete(c.photoId);
      await ctx.db.delete("checkins", c._id);
    }
    for (const x of await ctx.db.query("hearts").withIndex("by_trip_place", (q) => q.eq("tripId", tripId)).take(2000)) if (mine(x)) await ctx.db.delete("hearts", x._id);
    for (const x of await ctx.db.query("preferences").withIndex("by_trip_user", (q) => q.eq("tripId", tripId)).take(30)) if (mine(x)) await ctx.db.delete("preferences", x._id);
    for (const x of await ctx.db.query("votes").withIndex("by_trip_user", (q) => q.eq("tripId", tripId)).take(30)) if (mine(x)) await ctx.db.delete("votes", x._id);
    for (const x of await ctx.db.query("members").withIndex("by_trip_user", (q) => q.eq("tripId", tripId)).take(30)) if (mine(x)) await ctx.db.delete("members", x._id);
    if (!whole) return;
    for (const x of await ctx.db.query("plans").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(10)) await ctx.db.delete("plans", x._id);
    for (const x of await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(200)) await ctx.db.delete("quests", x._id);
    await ctx.db.delete("trips", tripId);
  },
});
