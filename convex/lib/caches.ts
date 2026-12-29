import { ActionCache } from "@convex-dev/action-cache";
import type { FunctionReference } from "convex/server";
import { components, internal } from "../_generated/api";
import type { Idea } from "./ideas";
import { TTL } from "./rules";
import type { City, Page, Place } from "./services";

// Written out by hand: the ideas action uses searchCache, so TypeScript cannot infer these.
type Cached<Args extends Record<string, unknown>, Result> = ActionCache<FunctionReference<"action", "internal", Args, Result>>;

const store = components.actionCache;

export const geoCache: Cached<{ name: string }, City | null> = new ActionCache(store, { action: internal.external.geocode, name: "geo-v1", ttl: TTL.geo });
export const placesCache: Cached<{ lat: number; lng: number }, Place[]> = new ActionCache(store, { action: internal.external.places, name: "places-v1", ttl: TTL.geo });
export const searchCache: Cached<{ query: string }, Page[]> = new ActionCache(store, { action: internal.external.search, name: "search-v1", ttl: TTL.web });
export const ideasCache: Cached<{ city: string; query: string }, Idea[]> = new ActionCache(store, { action: internal.external.ideas, name: "ideas-v1", ttl: TTL.web });
