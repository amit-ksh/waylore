import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const kind = v.union(v.literal("sight"), v.literal("food"), v.literal("activity"), v.literal("event"));

export default defineSchema({
  cities: defineTable({
    key: v.string(),
    name: v.string(),
    country: v.string(),
    status: v.union(v.literal("loading"), v.literal("ready"), v.literal("error")),
    researched: v.boolean(),
    fetchedAt: v.number(),
    error: v.optional(v.string()),
  })
    .index("by_key", ["key"])
    .index("by_researched", ["researched"]),

  places: defineTable({
    cityKey: v.string(),
    name: v.string(),
    kind,
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    externalId: v.string(),
    // Set only for ideas found on the web.
    quote: v.optional(v.string()),
    url: v.optional(v.string()),
    searchedAt: v.number(),
  }).index("by_city", ["cityKey"]),

  answers: defineTable({
    cityKey: v.string(),
    questionKey: v.string(),
    question: v.string(),
    status: v.union(v.literal("pending"), v.literal("answered"), v.literal("unknown"), v.literal("error")),
    answer: v.optional(v.string()),
    quote: v.optional(v.string()),
    url: v.optional(v.string()),
    searchedAt: v.number(),
    expiresAt: v.number(),
  }).index("by_city_question", ["cityKey", "questionKey"]),
});
