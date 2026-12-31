import { ConvexError, v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { env, type MutationCtx, type QueryCtx } from "../_generated/server";
import { WORKOS_CLIENT_ID } from "./publicConfig";

/** A random secret kept by the browser, used only while WorkOS is not configured. */
export const guest = v.optional(v.string());

export async function viewerKey(ctx: { auth: QueryCtx["auth"] }, secret?: string): Promise<string | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity) return identity.tokenIdentifier;
  // Tests cannot sign in to WorkOS. ALLOW_GUESTS is for a development deployment only.
  if ((WORKOS_CLIENT_ID && env.ALLOW_GUESTS !== "1") || !secret || secret.length < 32) return null;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return `guest:${[...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function viewer(ctx: QueryCtx, secret?: string) {
  const key = await viewerKey(ctx, secret);
  return key ? await ctx.db.query("users").withIndex("by_key", (q) => q.eq("key", key)).unique() : null;
}

export async function requireViewer(ctx: QueryCtx, secret?: string) {
  const user = await viewer(ctx, secret);
  if (!user) throw new ConvexError("Sign in first");
  return user;
}

/** Every trip read and write goes through this. */
export async function requireMember(ctx: QueryCtx | MutationCtx, tripId: Id<"trips">, secret?: string) {
  const user = await requireViewer(ctx, secret);
  const member = await ctx.db
    .query("members")
    .withIndex("by_trip_user", (q) => q.eq("tripId", tripId).eq("userId", user._id))
    .unique();
  if (!member) throw new ConvexError("You are not on this trip");
  return { user, member };
}
