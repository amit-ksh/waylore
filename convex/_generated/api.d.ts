/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as check from "../check.js";
import type * as checkins from "../checkins.js";
import type * as cities from "../cities.js";
import type * as crew from "../crew.js";
import type * as external from "../external.js";
import type * as guide from "../guide.js";
import type * as lib_caches from "../lib/caches.js";
import type * as lib_daily from "../lib/daily.js";
import type * as lib_geo from "../lib/geo.js";
import type * as lib_ideas from "../lib/ideas.js";
import type * as lib_planner from "../lib/planner.js";
import type * as lib_publicConfig from "../lib/publicConfig.js";
import type * as lib_queue from "../lib/queue.js";
import type * as lib_report from "../lib/report.js";
import type * as lib_rules from "../lib/rules.js";
import type * as lib_season from "../lib/season.js";
import type * as lib_services from "../lib/services.js";
import type * as lib_viewer from "../lib/viewer.js";
import type * as pipeline from "../pipeline.js";
import type * as planning from "../planning.js";
import type * as routes from "../routes.js";
import type * as seasons from "../seasons.js";
import type * as testing from "../testing.js";
import type * as trips from "../trips.js";
import type * as users from "../users.js";
import type * as voice from "../voice.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  check: typeof check;
  checkins: typeof checkins;
  cities: typeof cities;
  crew: typeof crew;
  external: typeof external;
  guide: typeof guide;
  "lib/caches": typeof lib_caches;
  "lib/daily": typeof lib_daily;
  "lib/geo": typeof lib_geo;
  "lib/ideas": typeof lib_ideas;
  "lib/planner": typeof lib_planner;
  "lib/publicConfig": typeof lib_publicConfig;
  "lib/queue": typeof lib_queue;
  "lib/report": typeof lib_report;
  "lib/rules": typeof lib_rules;
  "lib/season": typeof lib_season;
  "lib/services": typeof lib_services;
  "lib/viewer": typeof lib_viewer;
  pipeline: typeof pipeline;
  planning: typeof planning;
  routes: typeof routes;
  seasons: typeof seasons;
  testing: typeof testing;
  trips: typeof trips;
  users: typeof users;
  voice: typeof voice;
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
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
