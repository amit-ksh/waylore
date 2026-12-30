import { v } from "convex/values";
import { internalAction, type ActionCtx } from "./_generated/server";
import { searchCache } from "./lib/caches";
import { findEvents, findIdeas, type Idea } from "./lib/ideas";
import * as services from "./lib/services";

export const mode = v.union(v.literal("walk"), v.literal("bicycle"), v.literal("drive"));

// Each action is one outside request, so the cache component can store its result.

export const geocode = internalAction({
  args: { name: v.string() },
  handler: async (_ctx, { name }): Promise<services.City | null> => services.geocodeCity(name),
});

export const places = internalAction({
  args: { lat: v.number(), lng: v.number(), reach: v.optional(v.number()) },
  handler: async (_ctx, { lat, lng, reach }): Promise<services.Place[]> => services.placesNear(lat, lng, reach),
});

export const search = internalAction({
  args: { query: v.string() },
  handler: async (_ctx, { query }): Promise<services.Page[]> => services.searchWeb(query),
});

export const ideas = internalAction({
  args: { city: v.string(), query: v.string() },
  handler: async (ctx: ActionCtx, { city, query }): Promise<Idea[]> =>
    findIdeas(city, await searchCache.fetch(ctx, { query })),
});

export const locate = internalAction({
  args: { name: v.string(), city: v.string(), lat: v.number(), lng: v.number(), reach: v.optional(v.number()) },
  handler: async (_ctx, args): Promise<{ lat: number; lng: number } | null> => services.locatePlace(args.name, args.city, args.lat, args.lng, args.reach),
});

export const route = internalAction({
  args: { points: v.array(v.object({ lat: v.number(), lng: v.number() })), mode },
  handler: async (_ctx, { points, mode }): Promise<services.Route | null> => services.routeAlong(points, mode),
});

export const costs = internalAction({
  args: { city: v.string(), currency: v.optional(v.string()), places: v.array(v.object({ id: v.string(), name: v.string(), kind: v.string() })) },
  handler: async (_ctx, { city, currency, places }): Promise<services.Costs | null> => services.estimateCosts(city, places, currency),
});

export const photos = internalAction({
  args: { city: v.string(), lat: v.number(), lng: v.number(), names: v.array(v.string()), important: v.array(v.string()), reach: v.optional(v.number()) },
  handler: async (_ctx, { city, lat, lng, names, important, reach }): Promise<services.Wiki[]> => services.wikiPhotos(city, lat, lng, names, important, reach),
});

export const events = internalAction({
  args: { city: v.string(), query: v.string(), start: v.string(), end: v.string() },
  handler: async (ctx: ActionCtx, { city, query, start, end }): Promise<Idea[]> =>
    findEvents(city, await searchCache.fetch(ctx, { query }), start, end),
});
