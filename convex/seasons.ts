import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { searchCache } from "./lib/caches";
import { limits, searchPool } from "./lib/queue";
import { report } from "./lib/report";
import { DAY, STALE_JOB, TTL, normalize } from "./lib/rules";
import { vetNotes } from "./lib/season";
import { askModel, weatherYear } from "./lib/services";
import { month, note } from "./schema";

export const get = query({
  args: { cityKey: v.string() },
  handler: async (ctx, { cityKey }) => await ctx.db.query("seasons").withIndex("by_city", (q) => q.eq("cityKey", cityKey)).unique(),
});

/** Finds out about a place's year, unless that is under way or still fresh. */
export const request = mutation({
  args: { cityKey: v.string() },
  handler: async (ctx, { cityKey }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", cityKey)).unique();
    if (!city || city.lat === undefined) return;
    const old = await ctx.db.query("seasons").withIndex("by_city", (q) => q.eq("cityKey", cityKey)).unique();
    if (old && Date.now() < old.retryAt) return;
    // Nothing is shown when the day's ceiling is reached: dates can be picked without it.
    if (!(await limits.limit(ctx, "newSeason")).ok) return;
    const doc = { cityKey, loading: true, months: old?.months, notes: old?.notes ?? [], retryAt: Date.now() + STALE_JOB };
    if (old) await ctx.db.replace("seasons", old._id, doc);
    else await ctx.db.insert("seasons", doc);
    await searchPool.enqueueAction(ctx, internal.seasons.load, { cityKey });
  },
});

export const inputs = internalQuery({
  args: { cityKey: v.string() },
  handler: async (ctx, { cityKey }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", cityKey)).unique();
    if (!city || city.lat === undefined || city.lng === undefined) return null;
    const middle = (all: number[]) => all.sort((a, b) => a - b)[Math.floor(all.length / 2)];
    // The middle of an island can be a mountain, with weather of its own. Measure where its places are.
    const places = city.reach ? (await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", cityKey)).take(150)).filter((p) => p.lat !== undefined) : [];
    const at = places.length ? { lat: middle(places.map((p) => p.lat!)), lng: middle(places.map((p) => p.lng!)) } : { lat: city.lat, lng: city.lng };
    return { ...at, name: city.name, country: city.country, researched: city.researched };
  },
});

export const load = internalAction({
  args: { cityKey: v.string() },
  handler: async (ctx, { cityKey }) => {
    const city = await ctx.runQuery(internal.seasons.inputs, { cityKey });
    if (!city) return;
    // Either half is useful alone, so one failing does not lose the other.
    const [months, notes] = await Promise.all([
      weatherYear(city.lat, city.lng).then(async (months) => {
        // The weather arrives in a second or two, long before the reading is done.
        if (months) await ctx.runMutation(internal.seasons.save, { cityKey, months });
        return months;
      }).catch(async (e) => void (await report("weatherYear", e))),
      !city.researched
        ? []
        : (async () => {
            const pages = await searchCache.fetch(ctx, { query: normalize(`best time to visit ${city.name} ${city.country} cheapest months peak season prices crowds month by month`) });
            const out = await askModel(
              `What do these pages say about the time of year to visit ${city.name}? Return {"notes":[{"topic","months","name","quote","url"}]}, up to 14 of them. ` +
                `topic is exactly one of: cheap (prices are low then), pricey (prices are high then), quiet (few visitors then), busy (many visitors then), do (something particular to those months: a festival, a harvest, whales, surf). ` +
                `months is the list of month numbers, 1 to 12, that the sentence gives for this topic. name is only for do: the thing itself in a few words, written as in the sentence. ` +
                `quote is one whole sentence copied from the page that names those months; leave out anything whose sentence names no month.`,
              pages,
            );
            return vetNotes(out.notes, pages);
          })().catch(async (e) => void (await report("seasonNotes", e))),
    ]);
    const whole = Boolean(months) && Boolean(notes);
    await ctx.runMutation(internal.seasons.save, { cityKey, notes: notes ?? undefined, retryAt: Date.now() + (whole ? TTL.answer : DAY / 24) });
  },
});

export const save = internalMutation({
  args: { cityKey: v.string(), months: v.optional(v.array(month)), notes: v.optional(v.array(note)), retryAt: v.optional(v.number()) },
  handler: async (ctx, { cityKey, months, notes, retryAt }) => {
    const row = await ctx.db.query("seasons").withIndex("by_city", (q) => q.eq("cityKey", cityKey)).unique();
    // What could not be fetched this time keeps its last known value.
    if (row) await ctx.db.patch("seasons", row._id, { ...(retryAt ? { loading: false, retryAt } : {}), ...(months ? { months } : {}), ...(notes ? { notes } : {}) });
  },
});
