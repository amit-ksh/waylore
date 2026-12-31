import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { photo, stop } from "./schema";
import { metres } from "./lib/geo";
import { MAX_SEARCH_CITIES, STALE_JOB, TTL, normalize, sameName, sameSpelling } from "./lib/rules";
import { limits, searchPool } from "./lib/queue";

export const get = query({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (!city) return null;
    const places = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", key)).take(150);
    return { city, places };
  },
});

/** Starts loading a city, unless it is already loading or still fresh. */
export const request = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const key = normalize(name);
    if (key.length < 2) throw new ConvexError("Type a city name");
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    // Checking and inserting in one transaction means two visitors cannot start two jobs.
    const keep = city?.status === "ready" ? TTL.web : city?.status === "loading" ? STALE_JOB : 0;
    if (city && Date.now() - city.fetchedAt < keep) return key;

    const limit = await limits.limit(ctx, "newCity");
    if (!limit.ok) throw new ConvexError("Search is full for today. Cities already searched still work.");

    const doc = {
      key,
      name: city?.name ?? name.trim().slice(0, 80),
      country: city?.country ?? "",
      status: "loading" as const,
      researched: city?.researched ?? false,
      photo: city?.photo,
      currency: city?.currency,
      lat: city?.lat,
      lng: city?.lng,
      reach: city?.reach,
      fetchedAt: Date.now(),
    };
    if (city) await ctx.db.replace("cities", city._id, doc);
    else await ctx.db.insert("cities", doc);
    await searchPool.enqueueAction(ctx, internal.pipeline.loadCity, { key, name: doc.name });
    return key;
  },
});

/**
 * One record per place. A web idea joins the map place of the same name and keeps its id, so hearts
 * and quests still point at it; a refresh never removes a place a trip refers to.
 */
export const savePlaces = internalMutation({
  args: { cityKey: v.string(), places: v.array(v.object({ ...stop.fields, fame: v.optional(v.number()) })), dates: v.optional(v.string()) },
  handler: async (ctx, { cityKey, places, dates }) => {
    const stored = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", cityKey)).take(300);
    for (const p of places) {
      // An event is never merged with a place, even one of the same name such as its venue.
      const alike = stored.filter((x) => (x.kind === "event") === (p.kind === "event"));
      const old =
        alike.find((x) => x.externalId === p.externalId) ??
        alike.find((x) => sameSpelling(x.name, p.name)) ??
        // "Lalbagh" and "Lalbagh Botanical Gardens" on the same spot are one place.
        alike.find((x) => x.kind !== "food" && p.kind !== "food" && metres(x, p) < 300 && sameName(x.name, p.name, cityKey));
      if (old) {
        await ctx.db.patch("places", old._id, {
          ...p,
          externalId: old.externalId,
          lat: old.lat ?? p.lat,
          lng: old.lng ?? p.lng,
          kind: p.url ? p.kind : old.kind,
          photo: p.photo ?? old.photo,
          dates: dates ? [...new Set([...(old.dates ?? []), dates])] : old.dates,
          searchedAt: Date.now(),
        });
      } else {
        const id = await ctx.db.insert("places", { ...p, cityKey, searchedAt: Date.now(), dates: dates ? [dates] : undefined });
        stored.push((await ctx.db.get("places", id))!);
      }
    }
  },
});

/** Adds pictures, and a position where the map service had none. */
export const addPhotos = internalMutation({
  args: {
    key: v.string(),
    city: v.string(),
    found: v.array(v.object({ name: v.string(), photo: v.optional(photo), lat: v.optional(v.number()), lng: v.optional(v.number()) })),
  },
  handler: async (ctx, { key, city: cityName, found }) => {
    const byName = new Map(found.map((f) => [f.name, f]));
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    const cover = byName.get(cityName)?.photo;
    if (city && cover) await ctx.db.patch("cities", city._id, { photo: cover });
    const places = await ctx.db.query("places").withIndex("by_city", (q) => q.eq("cityKey", key)).take(300);
    // Some places, islands mostly, have only a map as their picture: show their best known sight instead.
    const pictured = places.map((p) => ({ fame: p.fame ?? 0, photo: byName.get(p.name)?.photo })).filter((p) => p.photo).sort((a, b) => b.fame - a.fame)[0];
    if (city && !cover && !city.photo && pictured) await ctx.db.patch("cities", city._id, { photo: pictured.photo });
    for (const place of places) {
      const match = byName.get(place.name);
      if (!match) continue;
      // For a landmark found on the web, Wikipedia's position beats a name search on the map, and check-ins rely on it.
      const better = place.externalId.startsWith("web:") && match.lat !== undefined && match.lng !== undefined;
      await ctx.db.patch("places", place._id, {
        photo: match.photo ?? place.photo,
        lat: better ? match.lat : (place.lat ?? match.lat),
        lng: better ? match.lng : (place.lng ?? match.lng),
      });
    }
  },
});

/** Cities people have really explored, for the home screen. */
export const recent = query({
  args: {},
  handler: async (ctx) => {
    const cities = await ctx.db.query("cities").order("desc").take(12);
    return cities
      .filter((c) => c.status === "ready")
      .sort((a, b) => Number(Boolean(b.photo)) - Number(Boolean(a.photo)))
      .slice(0, 6)
      .map((c) => ({ key: c.key, name: c.name, country: c.country, photo: c.photo, researched: c.researched, lat: c.lat, lng: c.lng }));
  },
});

/** The city's place in the world, saved first so the map can fly there while the rest loads. */
export const locate = internalMutation({
  args: { key: v.string(), name: v.string(), country: v.string(), currency: v.optional(v.string()), lat: v.number(), lng: v.number(), reach: v.optional(v.number()) },
  handler: async (ctx, { key, ...found }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (city) await ctx.db.patch("cities", city._id, found);
  },
});

export const finish = internalMutation({
  args: {
    key: v.string(),
    error: v.optional(v.string()),
    // Set when the places loaded but the web research did not.
    webError: v.optional(v.string()),
    releaseSlot: v.optional(v.boolean()),
  },
  handler: async (ctx, { key, error, webError, releaseSlot }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (!city) return;
    await ctx.db.patch("cities", city._id, {
      status: error ? "error" : "ready",
      error: error ?? webError,
      researched: releaseSlot ? false : city.researched,
      // A failed research is tried again on a visit a few minutes later.
      fetchedAt: webError ? Date.now() - TTL.web + STALE_JOB : Date.now(),
    });
  },
});

/** Takes one of the two web research slots, or says there is none left. */
export const claimResearch = internalMutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (!city) return false;
    if (city.researched) return "held" as const;
    const used = await ctx.db
      .query("cities")
      .withIndex("by_researched", (q) => q.eq("researched", true))
      .take(MAX_SEARCH_CITIES);
    if (used.length >= MAX_SEARCH_CITIES) return false;
    await ctx.db.patch("cities", city._id, { researched: true });
    return "new" as const;
  },
});
