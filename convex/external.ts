import { v } from "convex/values";
import { internalAction, type ActionCtx } from "./_generated/server";
import { searchCache } from "./lib/caches";
import { findIdeas, type Idea } from "./lib/ideas";
import * as services from "./lib/services";

// Each action is one outside request, so the cache component can store its result.

export const geocode = internalAction({
  args: { name: v.string() },
  handler: async (_ctx, { name }): Promise<services.City | null> => services.geocodeCity(name),
});

export const places = internalAction({
  args: { lat: v.number(), lng: v.number() },
  handler: async (_ctx, { lat, lng }): Promise<services.Place[]> => services.placesNear(lat, lng),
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
