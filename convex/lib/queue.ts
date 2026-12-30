import { Workpool } from "@convex-dev/workpool";
import { RateLimiter, DAY } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";

// Firecrawl's free plan allows two requests at once.
export const searchPool = new Workpool(components.searchPool, { maxParallelism: 2 });

// A ceiling on new outside work per day. Cached results are not counted.
export const limits = new RateLimiter(components.rateLimiter, {
  newCity: { kind: "fixed window", rate: 20, period: DAY },
  newSeason: { kind: "fixed window", rate: 30, period: DAY },
  newQuestion: { kind: "fixed window", rate: 60, period: DAY },
  newPlans: { kind: "fixed window", rate: 60, period: DAY },
  route: { kind: "fixed window", rate: 1500, period: DAY },
  voice: { kind: "fixed window", rate: 100, period: DAY },
});
