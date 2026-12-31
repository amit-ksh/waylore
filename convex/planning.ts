import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, mutation } from "./_generated/server";
import { costsCache } from "./lib/caches";
import { SIDE_QUEST_METRES, metres } from "./lib/geo";
import { buildPlans, mixed, sideQuests, toStop, tripDays, type Candidate } from "./lib/planner";
import { limits, searchPool } from "./lib/queue";
import { report } from "./lib/report";
import { STALE_JOB } from "./lib/rules";
import { isWet } from "./lib/season";
import { guest, requireMember } from "./lib/viewer";
import { stop } from "./schema";
import { nextOrder } from "./trips";

export const savePreferences = mutation({
  args: {
    guest,
    tripId: v.id("trips"),
    interests: v.array(v.string()),
    pace: v.union(v.literal("easy"), v.literal("full")),
    foodNeeds: v.string(),
    dailyLimit: v.optional(v.number()),
  },
  handler: async (ctx, { guest: secret, tripId, ...wishes }) => {
    const { user } = await requireMember(ctx, tripId, secret);
    const trip = await ctx.db.get("trips", tripId);
    // Locked once plans exist, so nobody can probe another's limit by editing and re-planning.
    if (!trip || trip.status !== "planning" || trip.building) throw new ConvexError("Preferences are locked while there are plans");
    if (wishes.dailyLimit !== undefined && !(wishes.dailyLimit > 0 && wishes.dailyLimit < 1e9)) throw new ConvexError("Enter a limit above zero");
    const doc = {
      tripId,
      userId: user._id,
      ...wishes,
      interests: wishes.interests.map((i) => i.trim().slice(0, 40)).filter(Boolean).slice(0, 8),
      foodNeeds: wishes.foodNeeds.slice(0, 120),
    };
    const old = await ctx.db.query("preferences").withIndex("by_trip_user", (q) => q.eq("tripId", tripId).eq("userId", user._id)).unique();
    if (old) await ctx.db.replace("preferences", old._id, doc);
    else await ctx.db.insert("preferences", doc);
  },
});

export const generate = mutation({
  args: { guest, tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const { member } = await requireMember(ctx, args.tripId, args.guest);
    if (member.role !== "organiser") throw new ConvexError("Only the organiser can make plans");
    const trip = await ctx.db.get("trips", args.tripId);
    const running = trip?.building && Date.now() - (trip.buildStartedAt ?? 0) < STALE_JOB;
    if (!trip || trip.status !== "planning" || running) return;
    const limit = await limits.limit(ctx, "newPlans");
    if (!limit.ok) throw new ConvexError("Planning is full for today");
    await ctx.db.patch("trips", args.tripId, { building: true, buildStartedAt: Date.now(), planError: undefined });
    await searchPool.enqueueAction(ctx, internal.planning.build, { tripId: args.tripId });
  },
});

export const inputs = internalQuery({
  args: { tripId: v.id("trips") },
  handler: async (ctx, { tripId }) => {
    const trip = await ctx.db.get("trips", tripId);
    if (!trip) return null;
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", trip.cityKey)).unique();
    const places = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", trip.cityKey)).take(150);
    const hearts = await ctx.db.query("hearts").withIndex("by_trip_place", (q) => q.eq("tripId", tripId)).take(500);
    const prefs = await ctx.db.query("preferences").withIndex("by_trip_user", (q) => q.eq("tripId", tripId)).take(20);
    // Events may be for other dates, so people add those by hand.
    const quests = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(80);
    // Nowhere someone has already been on this trip is suggested again.
    const checkins = await ctx.db.query("checkins").withIndex("by_trip", (q) => q.eq("tripId", tripId)).take(500);
    const been = new Set(quests.filter((q) => checkins.some((c) => c.questId === q._id)).map((q) => q.stop.externalId));
    const candidates: Candidate[] = places.filter((p) => p.kind !== "event" && !been.has(p.externalId)).map((p) => ({
      stop: toStop(p),
      fame: p.fame,
      hearts: hearts.filter((h) => h.externalId === p.externalId).length,
    }));
    for (const q of quests.filter((q) => q.type === "main" && !been.has(q.stop.externalId))) {
      const known = candidates.find((c) => c.stop.externalId === q.stop.externalId);
      if (known) known.picked = true;
      else candidates.push({ stop: toStop(q.stop), hearts: 0, picked: true });
    }
    const when = Number(trip.startDate.slice(5, 7));
    const month = (await ctx.db.query("seasons").withIndex("by_city", (q) => q.eq("cityKey", trip.cityKey)).unique())?.months?.[when - 1];
    const limitsGiven = prefs.flatMap((p) => (p.dailyLimit ? [p.dailyLimit] : []));
    return {
      city: city?.name ?? trip.cityKey,
      currency: city?.currency,
      reach: city?.reach,
      days: tripDays(trip.startDate, trip.endDate),
      candidates,
      wishes: {
        wet: isWet(month, when) ? { month: when, rainDays: month!.rainDays } : undefined,
        interests: [...new Set(prefs.flatMap((p) => p.interests).filter(Boolean))],
        pace: prefs.some((p) => p.pace === "easy") || !prefs.length ? ("easy" as const) : ("full" as const),
        lowestLimit: limitsGiven.length ? Math.min(...limitsGiven) : undefined,
      },
    };
  },
});

export const build = internalAction({
  args: { tripId: v.id("trips") },
  handler: async (ctx, { tripId }) => {
    try {
      const input = await ctx.runQuery(internal.planning.inputs, { tripId });
      if (!input) return;
      const { candidates, wishes, days, city, currency, reach } = input;
      if (!candidates.length) {
        await ctx.runMutation(internal.planning.save, { tripId, plans: [], error: "No places found yet for this city" });
        return;
      }
      // Estimate the likeliest stops only, to keep the request small. Limits never leave Convex.
      const order = mixed(candidates.map((c) => c.stop)).map((s) => s.externalId);
      const shortlist = [...candidates]
        .sort((a, b) => Number(Boolean(b.picked)) - Number(Boolean(a.picked)) || b.hearts - a.hearts || order.indexOf(a.stop.externalId) - order.indexOf(b.stop.externalId))
        .slice(0, 36);
      let estimate = null;
      try {
        estimate = await costsCache.fetch(ctx, { city, currency, places: shortlist.map(({ stop: s }) => ({ id: s.externalId, name: s.name, kind: s.kind })) });
      } catch (e) {
        await report("estimateCosts", e);
      }
      const costs = estimate ? Object.fromEntries(estimate.costs.map((c) => [c.id, c.cost])) : undefined;
      let plans = buildPlans(estimate ? shortlist : candidates, wishes, days, costs, reach);
      let note: string | undefined;
      if (!estimate && wishes.lowestLimit !== undefined) note = "Costs could not be estimated, so budgets were not applied.";
      if (!plans.length) {
        plans = buildPlans(candidates, wishes, days, undefined, reach);
        note = "Nothing fitted on estimated costs, so budgets were not applied.";
      }
      await ctx.runMutation(internal.planning.save, {
        tripId,
        plans: plans.map((p) => ({ ...p, currency: p.estCost === undefined ? undefined : estimate?.currency })),
        error: note,
      });
    } catch (e) {
      await report("buildPlans", e);
      await ctx.runMutation(internal.planning.save, { tripId, plans: [], error: "Planning failed. Try again." });
    }
  },
});

export const save = internalMutation({
  args: {
    tripId: v.id("trips"),
    error: v.optional(v.string()),
    plans: v.array(
      v.object({
        title: v.string(),
        stops: v.array(v.object({ day: v.number(), stop })),
        estCost: v.optional(v.number()),
        currency: v.optional(v.string()),
        reasons: v.array(v.string()),
      }),
    ),
  },
  handler: async (ctx, { tripId, plans, error }) => {
    const trip = await ctx.db.get("trips", tripId);
    if (!trip) return;
    for (const plan of plans) await ctx.db.insert("plans", { tripId, ...plan });
    await ctx.db.patch("trips", tripId, { building: false, planError: error, status: plans.length ? "voting" : "planning" });
  },
});

export const vote = mutation({
  args: { guest, tripId: v.id("trips"), planId: v.id("plans") },
  handler: async (ctx, args) => {
    const { user } = await requireMember(ctx, args.tripId, args.guest);
    const plan = await ctx.db.get("plans", args.planId);
    if (!plan || plan.tripId !== args.tripId) throw new ConvexError("That plan is gone");
    const old = await ctx.db.query("votes").withIndex("by_trip_user", (q) => q.eq("tripId", args.tripId).eq("userId", user._id)).unique();
    if (old) await ctx.db.patch("votes", old._id, { planId: args.planId });
    else await ctx.db.insert("votes", { tripId: args.tripId, userId: user._id, planId: args.planId });
  },
});

/** The organiser locks in a plan: its stops become the main quest, popular places nearby the side quests. */
export const choose = mutation({
  args: { guest, tripId: v.id("trips"), planId: v.id("plans") },
  handler: async (ctx, args) => {
    const { member } = await requireMember(ctx, args.tripId, args.guest);
    if (member.role !== "organiser") throw new ConvexError("Only the organiser can lock in a plan");
    const trip = await ctx.db.get("trips", args.tripId);
    const plan = await ctx.db.get("plans", args.planId);
    if (!trip || !plan || plan.tripId !== args.tripId || trip.status !== "voting") return;

    const existing = await ctx.db.query("quests").withIndex("by_trip", (q) => q.eq("tripId", args.tripId)).take(80);
    const have = new Set([...existing, ...plan.stops].map((q) => q.stop.externalId));
    let order = await nextOrder(ctx, args.tripId);
    for (const { day, stop: s } of plan.stops) {
      const old = existing.find((q) => q.stop.externalId === s.externalId);
      if (old) await ctx.db.patch("quests", old._id, { type: "main", day, order: order++ });
      else await ctx.db.insert("quests", { tripId: args.tripId, type: "main", day, order: order++, stop: s });
    }
    // Anything picked that the plan had no room for stays on the trip as a side quest.
    for (const q of existing.filter((q) => q.type === "main" && !plan.stops.some((s) => s.stop.externalId === q.stop.externalId))) await ctx.db.patch("quests", q._id, { type: "side", order: order++ });

    const places = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", trip.cityKey)).take(150);
    const hearts = await ctx.db.query("hearts").withIndex("by_trip_place", (q) => q.eq("tripId", args.tripId)).take(500);
    const loved = (id: string) => hearts.filter((h) => h.externalId === id).length;
    const nearby = sideQuests(places, plan.stops.map((s) => s.stop), loved, SIDE_QUEST_METRES).filter((p) => !have.has(p.externalId));
    for (const s of nearby.map(toStop)) {
      const day = plan.stops.reduce((best, x) => (metres(x.stop, s) < metres(best.stop, s) ? x : best)).day;
      await ctx.db.insert("quests", { tripId: args.tripId, type: "side", day, order: order++, stop: s });
    }
    await ctx.db.patch("trips", args.tripId, { status: "active" });
  },
});

export const reopen = mutation({
  args: { guest, tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const { member } = await requireMember(ctx, args.tripId, args.guest);
    if (member.role !== "organiser") throw new ConvexError("Only the organiser can reopen planning");
    for (const p of await ctx.db.query("plans").withIndex("by_trip", (q) => q.eq("tripId", args.tripId)).take(10))
      await ctx.db.delete("plans", p._id);
    for (const x of await ctx.db.query("votes").withIndex("by_trip_user", (q) => q.eq("tripId", args.tripId)).take(30))
      await ctx.db.delete("votes", x._id);
    await ctx.db.patch("trips", args.tripId, { status: "planning", planError: undefined });
  },
});
