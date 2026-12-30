import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { internalAction, type ActionCtx } from "./_generated/server";
import { eventsCache, geoCache, photosCache, ideasCache, locateCache, placesCache, searchCache } from "./lib/caches";
import type { Idea } from "./lib/ideas";
import type { Stop } from "./lib/planner";
import { report } from "./lib/report";
import { TTL, alsoKnownAs, answerTtl, normalize, questionQuery, vetAnswer } from "./lib/rules";
import { askModel, type City } from "./lib/services";

/** Gives web ideas a map position, so they can be shown and checked into. Events keep none. */
async function locate(ctx: ActionCtx, ideas: Idea[], city: City): Promise<(Stop & { fame: number })[]> {
  const out: (Stop & { fame: number })[] = [];
  const wide = city.reach ? { reach: city.reach } : {};
  for (const idea of ideas) {
    const point = idea.kind === "event" ? null : await locateCache.fetch(ctx, { name: idea.name, city: city.name, lat: city.lat, lng: city.lng, ...wide });
    out.push({ ...idea, ...(point ?? {}) });
  }
  return out;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export const loadCity = internalAction({
  args: { key: v.string(), name: v.string() },
  handler: async (ctx, { key, name }) => {
    try {
      const geo = await geoCache.fetch(ctx, { name: key });
      if (!geo) {
        await ctx.runMutation(internal.cities.finish, { key, error: "No city found with that name" });
        return;
      }
      await ctx.runMutation(internal.cities.locate, { key, name: geo.name, country: geo.country, currency: geo.currency, lat: geo.lat, lng: geo.lng, reach: geo.reach });
      // Map places first, so the screen fills before the slower web research.
      // Left out for a city, so what is already stored for it still counts.
      const wide = geo.reach ? { reach: geo.reach } : {};
      const places = await placesCache.fetch(ctx, { lat: geo.lat, lng: geo.lng, ...wide });
      await ctx.runMutation(internal.cities.savePlaces, { cityKey: key, places });

      const photos = { key, city: geo.name, lat: geo.lat, lng: geo.lng, ...wide };
      await ctx.scheduler.runAfter(0, internal.pipeline.addPhotos, { ...photos, ideas: false });

      // The places are usable on their own, so a failed web search does not fail the city.
      let webError: string | undefined;
      let releaseSlot = false;
      const slot = await ctx.runMutation(internal.cities.claimResearch, { key });
      if (slot) {
        try {
          // Not "events": near a holiday that finds only party adverts, and a trip's dates get their own search.
          const query = normalize(`best places to visit, things to do and where to eat in ${geo.name} ${geo.country}`);
          const ideas = await ideasCache.fetch(ctx, { city: geo.name, query });
          await ctx.runMutation(internal.cities.savePlaces, { cityKey: key, places: await locate(ctx, ideas, geo) });
        } catch (e) {
          await report("research", e);
          webError = "Web ideas could not be loaded. The places below still work.";
          releaseSlot = slot === "new";
        }
      }
      await ctx.runMutation(internal.cities.finish, { key, webError, releaseSlot });
      if (slot && !webError) await ctx.scheduler.runAfter(0, internal.pipeline.addPhotos, { ...photos, ideas: true });
    } catch (e) {
      await report("loadCity", e);
      await ctx.runMutation(internal.cities.finish, { key, error: message(e) });
    }
  },
});

export const answerQuestion = internalAction({
  args: { id: v.id("answers"), city: v.string(), question: v.string() },
  handler: async (ctx, { id, city, question }) => {
    try {
      const pages = await searchCache.fetch(ctx, { query: questionQuery(question, city) });
      const out = await askModel(
        `Question about ${city}: ${question}\nReturn {"answer","quote","url"}. ` +
          `If no page answers it, return {"answer":""}. If pages disagree, use the most authoritative one, such as an official site or Wikipedia. ` +
          `quote is the one sentence that answers it best. answer says in one or two plain sentences only what that quote supports: no other figures, names or sources, no caveats.`,
        pages,
      );
      const page = pages.find((p) => p.url === out?.url);
      const quote = String(out.quote ?? "");
      const answer = page ? vetAnswer(page.text, quote, String(out.answer ?? ""), [question, city, ...alsoKnownAs(city)].join(" ")) : null;
      await ctx.runMutation(internal.guide.save, {
        id,
        ...(answer && page
          ? { status: "answered" as const, answer, quote, url: page.url, ttl: answerTtl(question) }
          : { status: "unknown" as const, ttl: TTL.unknown }),
      });
    } catch (e) {
      await report("answerQuestion", e);
      // Expires at once, so asking again retries.
      await ctx.runMutation(internal.guide.save, { id, status: "error", ttl: 0 });
    }
  },
});

/** Real photos for the city and its places. Chain cafes would only get company logos, so map food is skipped. */
export const addPhotos = internalAction({
  // Runs once for the map places, then again for the web ideas, so pictures appear as early as possible.
  args: { key: v.string(), city: v.string(), lat: v.number(), lng: v.number(), ideas: v.boolean(), reach: v.optional(v.number()), tries: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { key, city, lat, lng, ideas, reach, tries = 0 } = args;
    try {
      const data = await ctx.runQuery(api.cities.get, { key });
      const wanted = (data?.places ?? []).filter((p) => !p.photo && p.kind !== "event" && (ideas ? p.url : p.kind !== "food"));
      const names = wanted.map((p) => p.name).sort().slice(0, 60);
      const important = wanted.filter((p) => p.url).map((p) => p.name).sort();
      const found = await photosCache.fetch(ctx, { city, lat, lng, names, important, ...(reach ? { reach } : {}) });
      await ctx.runMutation(internal.cities.addPhotos, { key, city, found });
    } catch (e) {
      // Wikipedia turns busy callers away for a while. Without another try the city would stay bare for a week.
      if (tries < 3) await ctx.scheduler.runAfter((tries + 1) * 2 * 60_000, internal.pipeline.addPhotos, { ...args, tries: tries + 1 });
      else await report("addPhotos", e);
    }
  },
});

/** Events for a trip's dates, stored with the city. Only for researched cities. */
export const loadEvents = internalAction({
  args: { cityKey: v.string(), city: v.string(), start: v.string(), end: v.string() },
  handler: async (ctx, { cityKey, city, start, end }) => {
    try {
      const month = new Date(`${start}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
      const query = normalize(`events and festivals in ${city} ${month}`);
      const places = await eventsCache.fetch(ctx, { city, query, start, end });
      await ctx.runMutation(internal.cities.savePlaces, { cityKey, places, dates: `${start}/${end}` });
    } catch (e) {
      await report("loadEvents", e);
    }
  },
});
