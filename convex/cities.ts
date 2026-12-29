import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { kind } from "./schema";
import { MAX_SEARCH_CITIES, TTL, normalize } from "./lib/rules";
import { limits, searchPool } from "./lib/queue";

export const get = query({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (!city) return null;
    const places = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", key)).take(120);
    return { city, places };
  },
});

/** Starts loading a city, unless it is already loading or still fresh. */
export const request = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const key = normalize(name);
    if (key.length < 2) throw new Error("Type a city name");
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    // Checking and inserting in one transaction means two visitors cannot start two jobs.
    if (city && city.status !== "error" && Date.now() - city.fetchedAt < TTL.web) return key;

    const limit = await limits.limit(ctx, "newCity");
    if (!limit.ok) throw new Error("Search is full for today. Cities already searched still work.");

    const doc = {
      key,
      name: city?.name ?? name.trim().slice(0, 80),
      country: city?.country ?? "",
      status: "loading" as const,
      researched: city?.researched ?? false,
      fetchedAt: Date.now(),
    };
    if (city) await ctx.db.replace("cities", city._id, doc);
    else await ctx.db.insert("cities", doc);
    await searchPool.enqueueAction(ctx, internal.pipeline.loadCity, { key, name: doc.name });
    return key;
  },
});

export const savePlaces = internalMutation({
  args: {
    cityKey: v.string(),
    source: v.union(v.literal("map"), v.literal("web")),
    places: v.array(
      v.object({
        name: v.string(),
        kind,
        externalId: v.string(),
        lat: v.optional(v.number()),
        lng: v.optional(v.number()),
        quote: v.optional(v.string()),
        url: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, { cityKey, source, places }) => {
    const old = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", cityKey)).take(300);
    for (const p of old) if ((p.url !== undefined) === (source === "web")) await ctx.db.delete("places", p._id);
    for (const p of places) await ctx.db.insert("places", { ...p, cityKey, searchedAt: Date.now() });
  },
});

export const finish = internalMutation({
  args: {
    key: v.string(),
    name: v.optional(v.string()),
    country: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { key, name, country, error }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (!city) return;
    await ctx.db.patch("cities", city._id, {
      status: error ? "error" : "ready",
      error,
      name: name ?? city.name,
      country: country ?? city.country,
      fetchedAt: Date.now(),
    });
  },
});

/** Takes one of the two web research slots, or says there is none left. */
export const claimResearch = internalMutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (!city) return false;
    if (city.researched) return true;
    const used = await ctx.db
      .query("cities")
      .withIndex("by_researched", (q) => q.eq("researched", true))
      .take(MAX_SEARCH_CITIES);
    if (used.length >= MAX_SEARCH_CITIES) return false;
    await ctx.db.patch("cities", city._id, { researched: true });
    return true;
  },
});
