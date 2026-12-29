# Hackathon log

- **Project:** Waylore
- **Event:** Build Break
- **What it does:** Type a city to find things to do, plan with friends by voice with private budgets, then play the plan as a main quest with side quests and a guide that quotes its sources.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** @convex-dev/action-cache, @convex-dev/rate-limiter, @convex-dev/workpool
- **Partner stack:** convex, workos, firecrawl, assemblyai, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, scheduled functions, file storage, realtime queries, components
- **Auth:** WorkOS (off until a client ID is set; a device-bound guest identity is on by default)
- **AI models:** accounts/fireworks/models/glm-5p3-flash (Fireworks, changeable with `FIREWORKS_MODEL`); AssemblyAI assemblyai-stt-3-7 / universal-2 (speech)
- **Started:** 2026-12-29T11:45:07Z
- **Last updated:** 2026-12-29T12:13:03Z

## Partner evidence

- **Convex:** schema, live queries, mutations, actions, file storage, a search queue, cache and daily limits (`convex/schema.ts`, `convex/convex.config.ts`, `convex/pipeline.ts`, `convex/trips.ts`)
- **WorkOS:** AuthKit sign-in, optional and off by default until the client ID is filled in (`convex/auth.config.ts`, `convex/lib/publicConfig.ts`, `src/main.tsx`, `src/session.tsx`)
- **Firecrawl:** searches the web and reads pages for ideas, events and guide answers (`convex/lib/services.ts`, `convex/external.ts`)
- **AssemblyAI:** turns spoken wishes and questions into text, then deletes the recording and the transcript (`convex/voice.ts`)
- **Sentry:** error capture in the React app and reports from failed background jobs, both off until a DSN is set (`src/main.tsx`, `convex/lib/report.ts`)

## Log

### 2026-12-29 - 816cf40
Started Waylore. A city search shows nearby places, then ideas found on the web,
each with a sentence checked against its page. The guide answers only with such a
quote, or says it does not know. Outside responses are cached and web research is
limited to two cities (`convex/pipeline.ts`, `convex/guide.ts`,
`convex/lib/rules.ts`). Convex features: schema, actions, scheduled functions,
components.

### 2026-12-29 - 83b4d08
Added trips with invite links, hearts, private preferences, planning in plain
code, voting, quests, check-ins and voice input. End-to-end tests run a real
local backend against a stand-in for the outside services (`convex/trips.ts`,
`convex/planning.ts`, `convex/checkins.ts`, `convex/voice.ts`,
`tests/e2e/flow.test.ts`). Convex features: file storage, queries, mutations.

### 2026-12-29 - 6d79659
Built the trip workspace, join page and guest sessions, then fixed what review
and a two-person browser walkthrough found: quests now come only from stored
places, recordings are deleted on every path, and phone layouts were reordered
(`src/trip/`, `convex/trips.ts`, `tests/ui/walk.mjs`). Convex features: realtime
queries.

### 2026-12-29 - 9aa8384
Checked the outside API calls against their docs and ran the app with a
realistic number of places. Unreadable model replies are no longer cached, side
quests and the place list mix kinds, and an accessibility audit is now part of
the browser walkthrough (`convex/lib/services.ts`, `convex/lib/planner.ts`,
`tests/ui/walk.mjs`).
