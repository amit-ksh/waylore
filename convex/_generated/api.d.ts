/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as cities from "../cities.js";
import type * as external from "../external.js";
import type * as guide from "../guide.js";
import type * as lib_caches from "../lib/caches.js";
import type * as lib_ideas from "../lib/ideas.js";
import type * as lib_queue from "../lib/queue.js";
import type * as lib_rules from "../lib/rules.js";
import type * as lib_services from "../lib/services.js";
import type * as pipeline from "../pipeline.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  cities: typeof cities;
  external: typeof external;
  guide: typeof guide;
  "lib/caches": typeof lib_caches;
  "lib/ideas": typeof lib_ideas;
  "lib/queue": typeof lib_queue;
  "lib/rules": typeof lib_rules;
  "lib/services": typeof lib_services;
  pipeline: typeof pipeline;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  searchPool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"searchPool">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  actionCache: import("@convex-dev/action-cache/_generated/component.js").ComponentApi<"actionCache">;
};
