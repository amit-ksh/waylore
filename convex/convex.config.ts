import { defineApp } from "convex/server";
import { v } from "convex/values";
import actionCache from "@convex-dev/action-cache/convex.config";
import rateLimiter from "@convex-dev/rate-limiter/convex.config";
import workpool from "@convex-dev/workpool/convex.config";

// Optional so the app deploys before keys are set; each call reports a missing one.
const app = defineApp({
  env: {
    GEOAPIFY_API_KEY: v.optional(v.string()),
    FIRECRAWL_API_KEY: v.optional(v.string()),
    FIREWORKS_API_KEY: v.optional(v.string()),
    FIREWORKS_MODEL: v.optional(v.string()),
  },
});
app.use(workpool, { name: "searchPool" });
app.use(rateLimiter);
app.use(actionCache);

export default app;
