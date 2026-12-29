import { env, internalAction } from "./_generated/server";
import { report } from "./lib/report";
import { endpoint, extractWishes, geocodeCity, key, placesNear, searchWeb } from "./lib/services";

const attempt = async (call: () => Promise<string>) => {
  try {
    return await call();
  } catch (e) {
    return `FAILED: ${e instanceof Error ? e.message : String(e)}`;
  }
};

/**
 * One small real request to each service: `npx convex run check:services`.
 * Spends about 7 Firecrawl credits. Never prints a key.
 */
export const services = internalAction({
  args: {},
  handler: async () => {
    let city: Awaited<ReturnType<typeof geocodeCity>> = null;
    return {
      geoapify: await attempt(async () => {
        city = await geocodeCity("Bengaluru");
        if (!city) return "FAILED: Bengaluru was not found";
        return `ok: ${city.name}, ${(await placesNear(city.lat, city.lng)).length} places`;
      }),
      firecrawl: await attempt(async () => {
        const pages = await searchWeb("Lalbagh Glass House history");
        const characters = pages.reduce((n, p) => n + p.text.length, 0);
        return characters ? `ok: ${pages.length} pages, ${characters} characters` : "FAILED: no page text came back";
      }),
      fireworks: await attempt(async () => {
        const wishes = await extractWishes("I love gardens and street food, and I am vegetarian.");
        return wishes?.interests.length ? `ok: heard ${wishes.interests.join(", ")}` : "FAILED: reply had no interests";
      }),
      sentry: await attempt(async () => {
        if (!env.SENTRY_DSN) return "FAILED: SENTRY_DSN is not set on the Convex deployment";
        const status = await report("serviceCheck", "Test event from check:services");
        return status === 200 ? "ok: test event accepted" : `FAILED: status ${status ?? "no response"}`;
      }),
      assemblyai: await attempt(async () => {
        const res = await fetch(endpoint("https://api.assemblyai.com/v2/transcript?limit=1"), { headers: { authorization: key("ASSEMBLYAI_API_KEY") } });
        return res.ok ? "ok: key accepted (record in the app to test speech)" : `FAILED: status ${res.status}`;
      }),
    };
  },
});
