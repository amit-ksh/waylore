import { ActionCache } from "@convex-dev/action-cache";
import type { FunctionReference } from "convex/server";
import { components, internal } from "../_generated/api";
import type { Idea } from "./ideas";
import { TTL } from "./rules";
import type { City, Costs, Page, Place, Route, Travel, Wiki } from "./services";

// Written out by hand: the ideas action uses searchCache, so TypeScript cannot infer these.
type Cached<Args extends Record<string, unknown>, Result> = ActionCache<FunctionReference<"action", "internal", Args, Result>>;

const store = components.actionCache;

export const geoCache: Cached<{ name: string }, City | null> = new ActionCache(store, { action: internal.external.geocode, name: "geo-v3", ttl: TTL.geo });
export const placesCache: Cached<{ lat: number; lng: number; reach?: number }, Place[]> = new ActionCache(store, { action: internal.external.places, name: "places-v3", ttl: TTL.geo });
export const searchCache: Cached<{ query: string }, Page[]> = new ActionCache(store, { action: internal.external.search, name: "search-v3", ttl: TTL.web });
export const ideasCache: Cached<{ city: string; query: string }, Idea[]> = new ActionCache(store, { action: internal.external.ideas, name: "ideas-v5", ttl: TTL.web });
export const locateCache: Cached<{ name: string; city: string; lat: number; lng: number; reach?: number }, { lat: number; lng: number } | null> = new ActionCache(store, { action: internal.external.locate, name: "locate-v3", ttl: TTL.geo });
export const costsCache: Cached<{ city: string; currency?: string; places: { id: string; name: string; kind: string }[] }, Costs | null> = new ActionCache(store, { action: internal.external.costs, name: "costs-v4", ttl: TTL.answer });
export const eventsCache: Cached<{ city: string; query: string; start: string; end: string }, Idea[]> = new ActionCache(store, { action: internal.external.events, name: "events-v4", ttl: TTL.web });
export const photosCache: Cached<{ city: string; lat: number; lng: number; names: string[]; important: string[]; reach?: number }, Wiki[]> = new ActionCache(store, { action: internal.external.photos, name: "photos-v2", ttl: TTL.geo });
/** Only routes between places. A route from where someone is standing is never stored. */
export const routeCache: Cached<{ points: { lat: number; lng: number }[]; mode: Travel }, Route | null> = new ActionCache(store, { action: internal.external.route, name: "route-v1", ttl: TTL.geo });
