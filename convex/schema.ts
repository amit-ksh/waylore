import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const kind = v.union(v.literal("sight"), v.literal("food"), v.literal("activity"), v.literal("event"));

// A real picture from Wikipedia and the Commons page that credits it.
export const photo = v.object({ url: v.string(), credit: v.string() });

// A copy of a place, kept on plans and quests so a city refresh cannot break a trip.
export const stop = v.object({
  externalId: v.string(),
  name: v.string(),
  kind,
  lat: v.optional(v.number()),
  lng: v.optional(v.number()),
  quote: v.optional(v.string()),
  url: v.optional(v.string()),
  photo: v.optional(photo),
});

/** One month of an average year, measured. */
export const month = v.object({ low: v.number(), high: v.number(), rainDays: v.number() });
/** Something a page says about a time of year, with the sentence that says it. */
export const note = v.object({
  topic: v.union(v.literal("cheap"), v.literal("pricey"), v.literal("quiet"), v.literal("busy"), v.literal("do")),
  months: v.array(v.number()),
  name: v.optional(v.string()),
  quote: v.string(),
  url: v.string(),
});

export default defineSchema({
  // bonus: XP from daily challenges, which belong to a person and not to a trip.
  users: defineTable({ key: v.string(), name: v.string(), bonus: v.optional(v.number()) }).index("by_key", ["key"]),

  // One row for each daily challenge finished, so none pays twice.
  dailies: defineTable({ userId: v.id("users"), day: v.string(), challenge: v.string(), xp: v.number() }).index("by_user_day", ["userId", "day"]),

  // Where someone is, only while they share it with one trip. Deleted when they stop or time runs out.
  positions: defineTable({ tripId: v.id("trips"), userId: v.id("users"), lat: v.number(), lng: v.number(), seenAt: v.number(), until: v.number() })
    .index("by_trip", ["tripId"])
    .index("by_user", ["userId"]),

  cities: defineTable({
    key: v.string(),
    name: v.string(),
    country: v.string(),
    status: v.union(v.literal("loading"), v.literal("ready"), v.literal("error")),
    researched: v.boolean(),
    fetchedAt: v.number(),
    error: v.optional(v.string()),
    photo: v.optional(photo),
    currency: v.optional(v.string()),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    // Only for an island or a small state: how far around its middle it is explored, in metres.
    reach: v.optional(v.number()),
  })
    .index("by_key", ["key"])
    .index("by_researched", ["researched"]),

  // dates: for events, each "start/end" window it was found for.
  places: defineTable({ cityKey: v.string(), searchedAt: v.number(), dates: v.optional(v.array(v.string())), fame: v.optional(v.number()), ...stop.fields }).index("by_city", ["cityKey", "externalId"]),

  // A place's year: months from January, and what pages say about them.
  seasons: defineTable({ cityKey: v.string(), loading: v.boolean(), months: v.optional(v.array(month)), notes: v.array(note), retryAt: v.number() }).index("by_city", ["cityKey"]),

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

  trips: defineTable({
    name: v.string(),
    cityKey: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    inviteCode: v.string(),
    status: v.union(v.literal("planning"), v.literal("voting"), v.literal("active")),
    building: v.boolean(),
    buildStartedAt: v.optional(v.number()),
    planError: v.optional(v.string()),
    // Started by taking a side quest from the map, with no plan or dates chosen.
    roam: v.optional(v.boolean()),
  }).index("by_inviteCode", ["inviteCode"]),

  members: defineTable({
    tripId: v.id("trips"),
    userId: v.id("users"),
    role: v.union(v.literal("organiser"), v.literal("friend")),
    points: v.number(),
  })
    .index("by_trip_user", ["tripId", "userId"])
    .index("by_user", ["userId"]),

  hearts: defineTable({ tripId: v.id("trips"), userId: v.id("users"), externalId: v.string() }).index("by_trip_place", [
    "tripId",
    "externalId",
    "userId",
  ]),

  // Read only by the owner and by the planner. No query returns another member's row.
  preferences: defineTable({
    tripId: v.id("trips"),
    userId: v.id("users"),
    interests: v.array(v.string()),
    pace: v.union(v.literal("easy"), v.literal("full")),
    foodNeeds: v.string(),
    dailyLimit: v.optional(v.number()),
  }).index("by_trip_user", ["tripId", "userId"]),

  plans: defineTable({
    tripId: v.id("trips"),
    title: v.string(),
    stops: v.array(v.object({ day: v.number(), stop })),
    estCost: v.optional(v.number()),
    currency: v.optional(v.string()),
    reasons: v.array(v.string()),
  }).index("by_trip", ["tripId"]),

  votes: defineTable({ tripId: v.id("trips"), userId: v.id("users"), planId: v.id("plans") }).index("by_trip_user", ["tripId", "userId"]),

  quests: defineTable({
    tripId: v.id("trips"),
    type: v.union(v.literal("main"), v.literal("side")),
    day: v.number(),
    order: v.number(),
    stop,
  }).index("by_trip", ["tripId", "order"]),

  checkins: defineTable({
    tripId: v.id("trips"),
    questId: v.id("quests"),
    userId: v.id("users"),
    method: v.union(v.literal("verified"), v.literal("visited")),
    points: v.number(),
    photoId: v.optional(v.id("_storage")),
    // The calendar day where the traveller was.
    day: v.optional(v.string()),
  })
    .index("by_trip", ["tripId"])
    .index("by_quest_user", ["questId", "userId"])
    .index("by_user", ["userId"]),
});
