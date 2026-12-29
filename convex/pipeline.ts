import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, type ActionCtx } from "./_generated/server";
import { eventsCache, geoCache, ideasCache, locateCache, placesCache, searchCache } from "./lib/caches";
import type { Idea } from "./lib/ideas";
import type { Stop } from "./lib/planner";
import { report } from "./lib/report";
import { TTL, answerTtl, checkAnswer, normalize, questionQuery } from "./lib/rules";
import { askModel, type City } from "./lib/services";

/** Gives web ideas a map position, so they can be shown and checked into. Events keep none. */
async function locate(ctx: ActionCtx, ideas: Idea[], city: City): Promise<Stop[]> {
  const out: Stop[] = [];
  for (const idea of ideas) {
    const point = idea.kind === "event" ? null : await locateCache.fetch(ctx, { name: idea.name, city: city.name, lat: city.lat, lng: city.lng });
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
      // Map places first, so the screen fills before the slower web research.
      const places = await placesCache.fetch(ctx, { lat: geo.lat, lng: geo.lng });
      await ctx.runMutation(internal.cities.savePlaces, { cityKey: key, places });

      // The places are usable on their own, so a failed web search does not fail the city.
      let webError: string | undefined;
      let releaseSlot = false;
      const slot = await ctx.runMutation(internal.cities.claimResearch, { key });
      if (slot) {
        try {
          const query = normalize(`best things to do, food and events in ${geo.name} ${geo.country}`);
          const ideas = await ideasCache.fetch(ctx, { city: geo.name, query });
          await ctx.runMutation(internal.cities.savePlaces, { cityKey: key, places: await locate(ctx, ideas, geo) });
        } catch (e) {
          await report("research", e);
          webError = "Web ideas could not be loaded. The places below still work.";
          releaseSlot = slot === "new";
        }
      }
      await ctx.runMutation(internal.cities.finish, { key, name: geo.name, country: geo.country, webError, releaseSlot });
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
          `If no page answers it, return {"answer":""}. Every number in the answer must appear in the quote.`,
        pages,
      );
      const page = pages.find((p) => p.url === out?.url);
      const ok = page && checkAnswer(page.text, String(out.quote ?? ""), String(out.answer ?? ""));
      await ctx.runMutation(internal.guide.save, {
        id,
        ...(ok
          ? { status: "answered" as const, answer: String(out.answer), quote: String(out.quote), url: page.url, ttl: answerTtl(question) }
          : { status: "unknown" as const, ttl: TTL.unknown }),
      });
    } catch (e) {
      await report("answerQuestion", e);
      // Expires at once, so asking again retries.
      await ctx.runMutation(internal.guide.save, { id, status: "error", ttl: 0 });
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
      await ctx.runMutation(internal.cities.savePlaces, { cityKey, places });
    } catch (e) {
      await report("loadEvents", e);
    }
  },
});
