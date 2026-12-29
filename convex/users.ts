import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { guest, viewer, viewerKey } from "./lib/viewer";

export const me = query({
  args: { guest },
  handler: async (ctx, args) => {
    const user = await viewer(ctx, args.guest);
    if (!user) return null;
    const trips = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", user._id)).take(100);
    return { name: user.name, points: trips.reduce((n, m) => n + m.points, 0) };
  },
});

/** Creates or renames the caller. */
export const save = mutation({
  args: { guest, name: v.string() },
  handler: async (ctx, args) => {
    const key = await viewerKey(ctx, args.guest);
    if (!key) throw new Error("Sign in first");
    const name = args.name.trim().slice(0, 40) || "Traveller";
    const user = await ctx.db.query("users").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (user) await ctx.db.patch("users", user._id, { name });
    else await ctx.db.insert("users", { key, name });
    return name;
  },
});
