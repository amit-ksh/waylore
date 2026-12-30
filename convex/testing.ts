import { removeAll } from "@convex-dev/action-cache";
import { components } from "./_generated/api";
import { env, internalMutation } from "./_generated/server";
import { limits } from "./lib/queue";

/** Empties the app tables before an end-to-end run. Refuses unless the test stub is configured. */
export const reset = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (!env.SERVICES_STUB_URL) throw new Error("Only for automated tests");
    const tables = ["users", "cities", "places", "answers", "trips", "members", "hearts", "preferences", "plans", "votes", "quests", "checkins", "dailies", "positions", "seasons"] as const;
    for (const table of tables) for (const row of await ctx.db.query(table).take(2000)) await ctx.db.delete(table, row._id);
    // Stubbed responses must not survive to be served once real keys are set.
    await removeAll(ctx, components.actionCache);
    for (const name of ["newCity", "newSeason", "newQuestion", "newPlans", "voice"] as const) await limits.reset(ctx, name);
  },
});
