# Waylore

**The map that plays like a game.** Try it: [kindred-condor-458.convex.site](https://kindred-condor-458.convex.site)

Name any city and Waylore fills the map with side quests: what to see, taste and try. Start one, follow a real route with Pip, check in when you arrive, and level up. When you want a plan, friends join by link, speak their wishes, keep their budgets private and vote.

| The globe | Side quests | On the way | Quest done |
|---|---|---|---|
| ![The globe](docs/images/phone-globe.jpg) | ![Side quests](docs/images/phone-city.jpg) | ![The route](docs/images/phone-way.jpg) | ![The reward](docs/images/phone-reward.jpg) |

![Planning on a desktop](docs/images/desktop-plans.jpg)

## Run it

```bash
npm install
npm run dev
```

`npm run dev` starts a Convex backend on your machine and opens the app. No Convex account is needed to try it locally.

Add the keys to the Convex deployment (never to the repo):

```bash
npx convex env set GEOAPIFY_API_KEY  ...   # places and routes (required)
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

**WorkOS:** sign-in is on, using the client ID in `convex/lib/publicConfig.ts`. Add `<your app's address>/callback` as a redirect URI, and the address as an allowed origin, in that WorkOS environment (`http://localhost:5173/callback` for local use). If people sign in at WorkOS but the app still shows "Sign in", check `WORKOS_ISSUER_ID` in the same file: WorkOS signs tokens in the name of the environment's main client, which can differ from your client ID. Exploring needs no sign-in. Empty the ID to use guest identities instead.

**Sentry in the browser:** set `VITE_SENTRY_DSN` in `.env.local`.

**Fireworks model:** defaults to `accounts/fireworks/models/glm-5p3-flash`; change it with `FIREWORKS_MODEL`.

## Partners

| Partner | What it does here | Code |
|---|---|---|
| Convex | Website hosting, data, live updates, search queue, cache, daily limits, check-in photos | `convex/` |
| Firecrawl | Web search and page text for ideas, events and answers | `convex/lib/services.ts` |
| AssemblyAI | Spoken wishes and questions | `convex/voice.ts` |
| WorkOS | Sign-in with AuthKit | `convex/auth.config.ts`, `src/session.tsx` |
| Sentry | Browser errors and failed background jobs | `src/errors.tsx`, `convex/lib/report.ts` |

Also used: Fireworks (language model), Geoapify (places and routes), MapLibre with OpenFreeMap tiles, Wikipedia (photos), Open-Meteo (weather records), TanStack Query, Motion.

## How it behaves

- **Two cities get web research** (`MAX_SEARCH_CITIES` in `convex/lib/rules.ts`). Other cities show places only. The live site has Bengaluru and Bali.
- **An island or a small state counts as a city** when the town of that name is little known: "Bali" is the island, not a village in Rajasthan (`pickPlace` in `convex/lib/rules.ts`).
- **Nothing is fetched twice** while a stored response is fresh: places for 30 days, searches for 7.
- **Answers need a quote.** The sentence must be on the page. If the answer has a number or name the sentence lacks, only the sentence is shown. This does not prove the answer follows from the sentence, so both are shown.
- **Side quests need no plan.** The first one starts a free-roaming adventure, which becomes a trip once it has dates.
- **Location** stays on the device, except for a route, a check-in or sharing with a crew. Only sharing stores it: the latest position, for one trip, deleted when it stops or after 2 hours.
- **Daily challenges** are the same three for everyone each day. The server counts them and pays once.
- **Offline:** save a city and its map, places, photos and your quests open without a signal. Check-ins made offline are sent later. New quests, routes and Pip's answers need a connection.
- **Pip's voice** is the device's own, so nothing is sent anywhere.
- **Budgets are private.** No query returns another member's limit. Plan prices are AI estimates and can hint at the lowest limit.
- **When to go:** picking dates shows each month's usual weather, averaged from three years of measurements, and whether it is cheaper, pricier, quiet or busy. Each of those claims keeps the sentence it came from, and code reads the months out of that sentence (`convex/lib/season.ts`). They are not live fares.
- **Plans are built by code** from stored places; the model never adds a stop. In a month with rain on most days they lean towards places with a roof, and say so.
- **Every day can be edited** by anyone on the trip: earlier, later, another day, or something similar nearby instead.
- **Between stops** the app says how long it takes: on foot up to about 1.6 km, by car beyond. Driving times are rough: map services assume empty roads, so a town speed is the least it allows.
- **Check-ins** only work at the place: within 150 m of its pin, 500 m for parks, beaches and lakes, 2 km for national parks and mountains (judged by the name). They earn 100 XP, or 40 for a side quest. A place the map could not find can be checked into from anywhere in its city, for 30 or 10 XP. The server measures the distance, but a device's location can be faked.

## Deploy

```bash
npx convex login
npm run deploy
```

This puts the backend and the website on Convex, with the `@convex-dev/static-hosting` component serving the site at `https://<deployment>.convex.site`. Set the keys on the production deployment too (`npx convex env set --prod ...`), and leave `SERVICES_STUB_URL` and `ALLOW_GUESTS` unset.

## Phone app

`mobile/` is a native Android and iOS app in React Native (Expo). It uses the same backend, rules, words, map style and artwork as the website, and native parts for the rest: MapLibre for the map, a GPU-drawn globe, and the phone's own location, camera, microphone and voice.

```bash
cd mobile
npm install
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease     # needs the Android SDK and JDK 17
```

The app is built to `mobile/android/app/build/outputs/apk/release/app-release.apk`. iOS needs a Mac: `npx expo run:ios`.

| Setting | For |
|---|---|
| `EXPO_PUBLIC_CONVEX_URL` | The live backend. Without it the app looks for one on this computer, over USB with `adb reverse tcp:3210 tcp:3210` |
| `EXPO_PUBLIC_APP_URL` | The website, used in invite links |

In WorkOS, add the redirect `app.waylore://auth/callback`.

`node tests/phone/tour.mjs` taps through the installed app on an emulated Android phone, using a build made with `EXPO_PUBLIC_GUEST=1`. Set the phone's animation scales to 0 first. It uses the real services, so it spends a few credits.

## Test

```bash
npm run typecheck
npm test            # rules and planner
npm run test:e2e    # a real local backend, with stand-ins for the outside services
npm run test:ui     # two people in Microsoft Edge, with an accessibility audit
```

The last two start what they need, spend no credits and put settings back afterwards. **They erase local data.** Stop any `vite` server for this project first. The browser cannot sign in to WorkOS in a test, so it uses guest identities, which the server accepts only while `ALLOW_GUESTS=1`.

## Art

Pip and the toys are modelled in code. `node art/render.mjs` draws them into `public/toys`, and `node art/icon.mjs` draws the app icon.

## Docs

The plan, design system, architecture and landing notes are in [`docs/`](docs/). Open them in a browser after `npm install`.

Map: OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors. Places and routes powered by Geoapify. Weather data by Open-Meteo.com. Photos from Wikimedia Commons, each linked to its credit. Typeface: Gabarito.

## License

Copyright 2026 amit-ksh. Licensed under the [Apache License 2.0](LICENSE). Map data, photos and quoted pages belong to their own authors and keep their own terms.
