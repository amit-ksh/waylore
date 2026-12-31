import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { searchCache } from "./lib/caches";
import { STALE_JOB, normalize, questionQuery } from "./lib/rules";
import { limits, searchPool } from "./lib/queue";

export const get = query({
  args: { id: v.id("answers") },
  handler: async (ctx, { id }) => await ctx.db.get("answers", id),
});

export const ask = mutation({
  args: { cityKey: v.string(), question: v.string() },
  handler: async (ctx, { cityKey, question }) => {
    const questionKey = normalize(question);
    if (questionKey.length < 3 || question.length > 200) throw new ConvexError("Ask a short question");
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", cityKey)).unique();
    if (!city?.researched) throw new ConvexError("Web research is off for this city");

    const hit = await ctx.db
      .query("answers")
      .withIndex("by_city_question", (q) => q.eq("cityKey", cityKey).eq("questionKey", questionKey))
      .unique();
    const running = hit?.status === "pending" && Date.now() - hit.searchedAt < STALE_JOB;
    if (hit && (running || (hit.status !== "pending" && hit.expiresAt > Date.now()))) return hit._id;

    const limit = await limits.limit(ctx, "newQuestion");
    if (!limit.ok) throw new ConvexError("Search is full for today. Saved answers still work.");

    const doc = { cityKey, questionKey, question, status: "pending" as const, searchedAt: Date.now(), expiresAt: 0 };
    const id = hit?._id ?? (await ctx.db.insert("answers", doc));
    if (hit) await ctx.db.replace("answers", id, doc);
    await searchPool.enqueueAction(ctx, internal.pipeline.answerQuestion, { id, city: city.name, question });
    return id;
  },
});

export const save = internalMutation({
  args: {
    id: v.id("answers"),
    status: v.union(v.literal("answered"), v.literal("unknown"), v.literal("error")),
    answer: v.optional(v.string()),
    quote: v.optional(v.string()),
    url: v.optional(v.string()),
    ttl: v.number(),
  },
  handler: async (ctx, { id, ttl, ...result }) => {
    await ctx.db.patch("answers", id, { ...result, searchedAt: Date.now(), expiresAt: Date.now() + ttl });
  },
});

/** "Report wrong" hides the answer and lets the next request search again. */
export const report = mutation({
  args: { id: v.id("answers") },
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get("answers", id);
    if (row?.status !== "answered") return;
    // Drop the stored search too, or the same pages would give the same answer.
    const city = await ctx.db.query("cities").withIndex("by_key", (q) => q.eq("key", row.cityKey)).unique();
    if (city) await searchCache.remove(ctx, { query: questionQuery(row.question, city.name) });
    await ctx.db.patch("answers", id, { status: "unknown", answer: undefined, quote: undefined, url: undefined, expiresAt: 0 });
  },
});
