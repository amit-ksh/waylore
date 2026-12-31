# Hackathon log

- **Project:** Waylore
- **Event:** Build Break
- **What it does:** A map that turns a city into side quests: find things to do, follow a real route, check in and level up. Friends can plan a trip together by voice with private budgets, and a guide quotes its sources.
- **Live app:** https://kindred-condor-458.convex.site
- **Repo:** https://github.com/amit-ksh/waylore
- **Frontend:** Convex static hosting (`@convex-dev/static-hosting`)
- **Convex deployment:** https://kindred-condor-458.convex.cloud
- **Components:** @convex-dev/action-cache, @convex-dev/rate-limiter, @convex-dev/static-hosting, @convex-dev/workpool
- **Partner stack:** convex, workos, firecrawl, assemblyai, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, scheduled functions, file storage, realtime queries, components
- **Auth:** WorkOS
- **AI models:** accounts/fireworks/models/glm-5p3-flash (Fireworks, changeable with `FIREWORKS_MODEL`); AssemblyAI assemblyai-stt-3-7 / universal-2 (speech)
- **Started:** 2026-12-29T11:45:07Z
- **Last updated:** 2026-12-30T06:49:20Z

## Partner evidence

- **Convex:** schema, live queries, mutations, actions, file storage, a search queue, cache and daily limits (`convex/schema.ts`, `convex/convex.config.ts`, `convex/pipeline.ts`, `convex/trips.ts`)
- **WorkOS:** AuthKit sign-in to plan, save and check in; exploring is open to all (`convex/auth.config.ts`, `convex/lib/publicConfig.ts`, `src/main.tsx`, `src/session.tsx`)
- **Firecrawl:** searches the web and reads pages for ideas, events and guide answers (`convex/lib/services.ts`, `convex/external.ts`)
- **AssemblyAI:** turns spoken wishes and questions into text, then deletes the recording and the transcript (`convex/voice.ts`)
- **Sentry:** error capture in the React app and reports from failed background jobs, both off until a DSN is set (`src/errors.tsx`, `convex/lib/report.ts`)

## Log

### 2026-12-29 - 3758989
Started Waylore. A city search shows nearby places, then ideas found on the web,
each with a sentence checked against its page. The guide answers only with such a
quote, or says it does not know. Outside responses are cached and web research is
limited to two cities (`convex/pipeline.ts`, `convex/guide.ts`,
`convex/lib/rules.ts`). Convex features: schema, actions, scheduled functions,
components.

### 2026-12-29 - 348c7f9
Added trips with invite links, hearts, private preferences, planning in plain
code, voting, quests, check-ins and voice input. End-to-end tests run a real
local backend against a stand-in for the outside services (`convex/trips.ts`,
`convex/planning.ts`, `convex/checkins.ts`, `convex/voice.ts`,
`tests/e2e/flow.test.ts`). Convex features: file storage, queries, mutations.

### 2026-12-29 - d7adc63
Built the trip workspace, join page and guest sessions, then fixed what review
and a two-person browser walkthrough found: quests now come only from stored
places, recordings are deleted on every path, and phone layouts were reordered
(`src/trip/`, `convex/trips.ts`, `tests/ui/walk.mjs`). Convex features: realtime
queries.

### 2026-12-29 - 666ba6b
Checked the outside API calls against their docs and ran the app with a
realistic number of places. Unreadable model replies are no longer cached, side
quests and the place list mix kinds, and an accessibility audit is now part of
the browser walkthrough (`convex/lib/services.ts`, `convex/lib/planner.ts`,
`tests/ui/walk.mjs`).

### 2026-12-29 - working tree
First run against the real services. Fixed a name check that rejected every web
idea on long pages, gave events their own dated search, tightened map places and
pins, and turned on WorkOS sign-in (`convex/lib/ideas.ts`,
`convex/lib/services.ts`, `convex/check.ts`, `convex/lib/publicConfig.ts`).

### 2026-12-29 - 665999a
Redesigned every screen around real photos from Wikipedia, each with its credit.
Rebuilt the planner so picked places are always included and days stay in one
area. Places rank by how many pages mention them. The guide shows the quoted
sentence alone when an answer goes beyond it (`convex/lib/planner.ts`,
`convex/lib/rules.ts`, `convex/lib/services.ts`).

### 2026-12-29 - c80c7fc
Side quests can be started from the map with no plan. Added routes along real
streets, where a traveller's own position is used once and never stored, and a
passport counted from check-ins (`convex/routes.ts`, `convex/trips.ts`,
`convex/users.ts`). Convex features: actions, components, indexes.

### 2026-12-29 - 708cbd7
Made the map the app: a globe that flies down to a city, photo pins,
turn-by-turn routes, check-in rewards, levels and badges. Added an original
mascot modelled in code, a new logo and one design system
(`src/world/`, `src/Go.tsx`, `src/Reward.tsx`, `art/`, `src/theme.css`). Checked
on an Android phone with the real services, using a guest identity.

### 2026-12-29 - cd2af1a
Added daily challenges and streaks counted on the server, sharing a position
with a trip's crew for up to two hours, saved cities that open without a
connection, and spoken answers and turns (`convex/lib/daily.ts`,
`convex/crew.ts`, `src/offline.ts`, `src/speech.ts`). Convex features: scheduled
functions.

### 2026-12-29 - 44b43bb
Wrote a native phone app in React Native with the same backend, rules and
artwork as the website, sign-in through the phone's browser, and a globe drawn
on the GPU (`mobile/`, `shared/`). Fixed WorkOS sign-in, whose tokens carry the
environment's main client as issuer (`convex/auth.config.ts`).

### 2026-12-30 - e4fde6d
Tested the phone app from end to end on an emulated Android phone and fixed what
that found: the microphone was missing from the build, saved trips could not be
opened offline, and a trip kept on a device stayed visible after its owner's
session ended (`mobile/app.json`, `mobile/src/City.tsx`, `mobile/src/offline.ts`,
`src/offline.ts`, `tests/phone/tour.mjs`).

### 2026-12-30 - 5f980d4
Put the backend and the website online on Convex, with the static hosting
component serving the site (`convex/convex.config.ts`). Added Bali as the second
researched place, which needed islands and small states to be found and searched
across their whole area (`convex/lib/rules.ts`, `convex/lib/services.ts`). Pins
now take the closest name instead of the first that shares a word, and photos are
tried again when Wikipedia is busy (`convex/pipeline.ts`).
Convex features: components, static hosting, scheduled functions.

### 2026-12-30 - 49c3441
Picking dates now says what a month is like: measured weather, and cheaper, pricier,
quiet or busy, each with its sentence found through Firecrawl and checked by code
(`convex/seasons.ts`, `convex/lib/season.ts`). Plans lean indoors in rainy months.
Anyone on a trip can move, reorder and swap stops, seen live by the others
(`convex/trips.ts`, `src/trip/Edit.tsx`), and each day shows the travel between
its stops (`convex/routes.ts`). Both on the website and in the phone app.
Convex features: actions, realtime queries, components.

### 2026-12-31 - 5a12cb8
A quest can now only be finished at the place. The server measures the distance
and turns away anyone too far off, with more room for parks, beaches and
mountains (`convex/checkins.ts`, `convex/lib/geo.ts`). Messages from the server
now reach people on the live site, where Convex hides ordinary errors
(`shared/play.ts`).
Convex features: mutations, application errors.
