import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { geoCache, ideasCache, placesCache, searchCache } from "./lib/caches";
import { TTL, answerTtl, checkAnswer, normalize, questionQuery } from "./lib/rules";
import { askModel } from "./lib/services";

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
      await ctx.runMutation(internal.cities.savePlaces, { cityKey: key, source: "map", places });

      if (await ctx.runMutation(internal.cities.claimResearch, { key })) {
        const query = normalize(`best things to do, food and events in ${geo.name} ${geo.country}`);
        const ideas = await ideasCache.fetch(ctx, { city: geo.name, query });
        await ctx.runMutation(internal.cities.savePlaces, { cityKey: key, source: "web", places: ideas });
      }
      await ctx.runMutation(internal.cities.finish, { key, name: geo.name, country: geo.country });
    } catch (e) {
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
      console.error(message(e));
      // Expires at once, so asking again retries.
      await ctx.runMutation(internal.guide.save, { id, status: "error", ttl: 0 });
    }
  },
});
