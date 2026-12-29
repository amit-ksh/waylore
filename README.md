# Waylore

**Plan the trip together. Then play it.**

Type a city and Waylore looks for things to do. Plan with friends, speaking your wishes and keeping your budget private. The plan becomes a **main quest**, popular places nearby become **side quests**, and the guide shows the sentence it found or says it does not know.

## Run it

```bash
npm install
npm run dev
```

`npm run dev` starts a Convex backend on your machine and opens the app. No Convex account is needed to try it locally.

Add the keys to the Convex deployment (never to the repo):

```bash
npx convex env set GEOAPIFY_API_KEY  ...   # places (required)
npx convex env set FIRECRAWL_API_KEY ...   # web search
npx convex env set FIREWORKS_API_KEY ...   # ideas, answers, cost estimates
npx convex env set ASSEMBLYAI_API_KEY ...  # voice
npx convex env set SENTRY_DSN ...          # optional
```

Then check them with one small real request each (about 7 Firecrawl credits):

```bash
npx convex run check:services
```

| Without | What happens |
|---|---|
| Geoapify | No city loads; the screen names the missing key |
| Firecrawl or Fireworks | Places may load, then the city reports the missing key. No web ideas or guide answers |
| AssemblyAI | Voice reports an error; typing works |
| WorkOS client ID | Visitors use a guest identity tied to their browser |
| Sentry DSN | No error reporting |

**WorkOS:** sign-in is on, using the client ID in `convex/lib/publicConfig.ts`. Add `<your app's address>/callback` as a redirect URI, and the address as an allowed origin, in that WorkOS environment (`http://localhost:5173/callback` for local use). Exploring needs no sign-in. Empty the ID to use guest identities instead.

**Sentry in the browser:** set `VITE_SENTRY_DSN` in `.env.local`.

**Fireworks model:** defaults to `accounts/fireworks/models/glm-5p3-flash`; change it with `FIREWORKS_MODEL`.

## Partners

| Partner | What it does here | Code |
|---|---|---|
| Convex | Data, live updates, search queue, cache, daily limits, photos | `convex/` |
| Firecrawl | Web search and page text for ideas, events and answers | `convex/lib/services.ts` |
| AssemblyAI | Spoken wishes and questions | `convex/voice.ts` |
| WorkOS | Sign-in with AuthKit | `convex/auth.config.ts`, `src/session.tsx` |
| Sentry | Browser errors and failed background jobs | `src/main.tsx`, `convex/lib/report.ts` |

Also used: Fireworks (language model), Geoapify (places), TanStack Query, Motion.

## How it behaves

- **Two cities get web research** (`MAX_SEARCH_CITIES` in `convex/lib/rules.ts`). Other cities show places only.
- **Nothing is fetched twice** while a stored response is fresh: places for 30 days, searches for 7.
- **Answers need a quote.** The sentence must be on the page, and every number in the answer must be in the sentence. This does not prove the answer follows from the sentence, so both are shown.
- **Budgets are private.** No query returns another member's limit. Plan prices are AI estimates and can hint at the lowest limit.
- **Plans are built by code** from stored places; the model never adds a stop.
- **Check-ins** within 150 m are "verified here" (100 points, 40 for a side quest); otherwise "visited" (30 and 10). Location can be faked.
- **The map is a sketch** drawn from coordinates, with links to OpenStreetMap.

## Deploy

```bash
npx convex login
npx convex deploy --cmd "npm run build"
```

Then host `dist/`. `vercel.json` sends every path to the app. Set the keys on the production deployment too, and leave `SERVICES_STUB_URL` unset.

## Test

```bash
npm run typecheck
npm test            # rules and planner
```

End-to-end tests use a real local backend and a stub in place of the outside services, so they spend no credits. **They erase local data.**

```bash
npx convex dev                                   # terminal 1
npx convex env set SERVICES_STUB_URL http://127.0.0.1:4599
npx convex env set GEOAPIFY_API_KEY stub         # and the same for FIRECRAWL, FIREWORKS, ASSEMBLYAI
npm run test:e2e                                 # terminal 2
```

For the two-person browser walkthrough (needs Microsoft Edge), also run `node tests/e2e/stub.mjs` and `VITE_GUEST_ONLY=1 npx vite --port 5173`, then `node tests/ui/walk.mjs`. Tests cannot sign in to WorkOS, so they use guest identities; the server allows those only while `SERVICES_STUB_URL` is set.

Afterwards remove the stub settings with `npx convex env remove SERVICES_STUB_URL` and set your real keys.

## Docs

Product plan, design system, architecture and landing notes are in [`docs/`](docs/).

Place data © OpenStreetMap contributors. Places powered by Geoapify.
