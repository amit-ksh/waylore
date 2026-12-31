// Drives the real local Convex backend; only the outside services are stubbed.
// Run it with `npm run test:e2e`, which sets everything up.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api } from "../../convex/_generated/api";
import { checkinArea } from "../../convex/lib/geo";
import type { Id } from "../../convex/_generated/dataModel";
// @ts-expect-error plain JavaScript helper
import { PORT, startStub } from "./stub.mjs";

const url = /VITE_CONVEX_URL=(\S+)/.exec(readFileSync(".env.local", "utf8"))![1];
const db = new ConvexHttpClient(url);
const run = Date.now().toString(36);
const alice = "a".repeat(64);
const bob = "b".repeat(64);
const eve = "e".repeat(64);
let server: { close(): void };

async function until<T>(read: () => Promise<T>, done: (v: T) => boolean, label: string): Promise<T> {
  for (let i = 0; i < 150; i++) {
    const value = await read();
    if (done(value)) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${label}`);
}
const stats = async () => (await fetch(`http://127.0.0.1:${PORT}/__stats`)).json() as Promise<{ counts: Record<string, number>; seen: { method: string; path: string; body: string }[] }>;

async function loadCity(name: string) {
  const key = await db.mutation(api.cities.request, { name });
  return until(() => db.query(api.cities.get, { key }), (c) => c?.city.status !== "loading", `city ${name}`).then((c) => ({ key, ...c! }));
}
async function ask(cityKey: string, question: string) {
  const id = await db.mutation(api.guide.ask, { cityKey, question });
  return until(() => db.query(api.guide.get, { id }), (a) => a?.status !== "pending", question).then((a) => ({ id, ...a! }));
}

beforeAll(async () => {
  server = await startStub();
  await db.mutation(api.users.save, { guest: alice, name: "Asha" });
  await db.mutation(api.users.save, { guest: bob, name: "Ben" });
  await db.mutation(api.users.save, { guest: eve, name: "Eve" });
});
afterAll(() => server.close());

let cityKey = "";
let tripId: Id<"trips">;
const trip = (guest: string) => db.query(api.trips.get, { guest, tripId });

describe("city and guide", () => {
  it("keeps places usable and frees the research slot when the web search fails", async () => {
    const city = await loadCity(`flaky ${run}`);
    expect(city.city).toMatchObject({ status: "ready", researched: false });
    expect(city.city.error).toContain("could not be loaded");
    expect(city.places.length).toBeGreaterThan(0);
  });

  it("shows map places and keeps only web ideas whose quote is on the page", async () => {
    const city = await loadCity(`alpha ${run}`);
    cityKey = city.key;
    expect(city.city).toMatchObject({ status: "ready", researched: true });
    const names = city.places.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(["City Palace", "Coffee House", "Green Garden"]));
    expect(names).not.toContain("Invented Tower");
    // The map place and the web idea are one record.
    expect(names.filter((n) => n === "City Palace")).toHaveLength(1);
    const web = city.places.find((p) => p.name === "City Palace");
    expect(web!.externalId).toBe("geo-City Palace");
    expect(web).toMatchObject({ url: "https://example.org/guide" });
    expect(web!.lat).toBeTypeOf("number");
    expect(city.city.currency).toBe("INR");
  });

  it("adds real photos after the places, only where an article fits", async () => {
    const city = await until(() => db.query(api.cities.get, { key: cityKey }), (c) => c!.places.some((p) => p.photo), "photos");
    expect(city!.city.photo?.credit).toContain("commons.wikimedia.org");
    expect(city!.places.find((p) => p.name === "Green Garden")!.photo).toBeDefined();
    expect(city!.places.find((p) => p.name.startsWith("Heritage Site"))!.photo).toBeUndefined();
  });

  it("does not call any service again for the same city", async () => {
    const before = (await stats()).counts;
    await loadCity(`  ALPHA ${run}!`);
    expect((await stats()).counts).toEqual(before);
  });

  it("tells what a year is like, keeping only claims their sentence supports", async () => {
    const year = async (key: string) => {
      await db.mutation(api.seasons.request, { cityKey: key });
      return (await until(() => db.query(api.seasons.get, { cityKey: key }), (s) => s?.loading === false, "seasons"))!;
    };
    const found = await year(cityKey);
    expect(found.months).toHaveLength(12);
    expect(found.months![0]).toEqual({ low: 18, high: 29, rainDays: 20 });
    expect(found.months![1].rainDays).toBe(0);
    // September was the model's own idea, and the December price was on no page.
    expect(found.notes.map((n) => [n.topic, n.months, n.name])).toEqual([["cheap", [6, 7, 8], undefined], ["do", [1], "kite festival"]]);
    const before = (await stats()).counts;
    await year(cityKey);
    expect((await stats()).counts).toEqual(before);
    // A place without web research still has its weather.
    await db.mutation(api.seasons.request, { cityKey: "no such place" });
    expect(await db.query(api.seasons.get, { cityKey: "no such place" })).toBeNull();
  });

  it("reports a city that does not exist", async () => {
    expect((await loadCity(`nowhere ${run}`)).city.error).toContain("No city found");
  });

  it("answers with a quote, then from the store without searching again", async () => {
    const first = await ask(cityKey, "When was the palace built?");
    expect(first).toMatchObject({ status: "answered", answer: "It was completed in 1887." });
    expect(first.quote).toContain("1887");
    const before = (await stats()).counts;
    expect((await ask(cityKey, "when was the PALACE built")).id).toBe(first.id);
    expect((await stats()).counts).toEqual(before);
  });

  it("says it does not know when a number is not in the quote, or nothing answers", async () => {
    expect((await ask(cityKey, "How tall is the palace?")).status).toBe("unknown");
    expect((await ask(cityKey, "Where is the unicorn?")).status).toBe("unknown");
  });

  it("reports a broken model reply as an error and tries again next time", async () => {
    expect((await ask(cityKey, "A garbled question?")).status).toBe("error");
    const before = (await stats()).counts["api.fireworks.ai"];
    expect((await ask(cityKey, "A garbled question?")).status).toBe("error");
    // Asked twice each time: the first reply and one retry.
    expect((await stats()).counts["api.fireworks.ai"]).toBe(before + 2);
  });

  it("hides an answer reported as wrong and searches once more", async () => {
    const answer = await ask(cityKey, "Who opened the palace in which year?");
    await db.mutation(api.guide.report, { id: answer.id });
    expect((await db.query(api.guide.get, { id: answer.id }))?.status).toBe("unknown");
    const before = (await stats()).counts["api.firecrawl.dev"];
    await ask(cityKey, "Who opened the palace in which year?");
    expect((await stats()).counts["api.firecrawl.dev"]).toBe(before + 1);
  });

  it("researches two cities and no more", async () => {
    expect((await loadCity(`beta ${run}`)).city.researched).toBe(true);
    const third = await loadCity(`gamma ${run}`);
    expect(third.city.researched).toBe(false);
    expect(third.places.length).toBeGreaterThan(0);
    await expect(db.mutation(api.guide.ask, { cityKey: third.key, question: "Anything here?" })).rejects.toThrow(/research is off/);
  });
});

describe("a trip", () => {
  it("is visible only to members, joined by invite link", async () => {
    tripId = await db.mutation(api.trips.create, { guest: alice, cityKey, startDate: "2027-01-02", endDate: "2027-01-03" });
    const made = (await trip(alice))!;
    expect(made.me.role).toBe("organiser");
    expect(await trip(eve)).toBeNull();
    await db.mutation(api.trips.join, { guest: bob, inviteCode: made.trip.inviteCode });
    await db.mutation(api.trips.join, { guest: bob, inviteCode: made.trip.inviteCode });
    expect((await trip(bob))!.members.map((m) => m.name)).toEqual(["Asha", "Ben"]);
    await expect(db.mutation(api.trips.heart, { guest: eve, tripId, externalId: "x" })).rejects.toThrow(/not on this trip/);
  });

  it("adds events for the dates", async () => {
    const city = await until(() => db.query(api.cities.get, { key: cityKey }), (c) => c!.places.some((p) => p.kind === "event"), "events");
    expect(city!.places.find((p) => p.kind === "event")!.name).toBe("Winter Flower Fair");
    expect(city!.places.find((p) => p.name === "City Palace")!.kind).toBe("sight");
    expect(city!.places.find((p) => p.kind === "event")!.dates).toEqual(["2027-01-02/2027-01-03"]);
  });

  it("toggles hearts", async () => {
    await db.mutation(api.trips.heart, { guest: alice, tripId, externalId: "geo-Old Temple" });
    await db.mutation(api.trips.heart, { guest: bob, tripId, externalId: "geo-Old Temple" });
    expect((await trip(alice))!.hearts).toHaveLength(2);
    await db.mutation(api.trips.heart, { guest: bob, tripId, externalId: "geo-Old Temple" });
    expect((await trip(alice))!.hearts).toEqual([{ externalId: "geo-Old Temple", yours: true }]);
  });

  it("adds a quest only from a stored place", async () => {
    await expect(db.mutation(api.trips.addQuest, { guest: bob, tripId, type: "side", externalId: "made-up" })).rejects.toThrow(/no longer listed/);
    await db.mutation(api.trips.addQuest, { guest: bob, tripId, type: "side", externalId: "geo-Boat Club" });
    await db.mutation(api.trips.addQuest, { guest: bob, tripId, type: "side", externalId: "geo-Boat Club" });
    expect((await trip(bob))!.quests.map((q) => q.stop.name)).toEqual(["Boat Club"]);
  });

  it("turns speech into preferences and deletes both copies of the recording", async () => {
    const upload = await db.mutation(api.voice.uploadUrl, { guest: bob });
    const { storageId } = await (await fetch(upload, { method: "POST", headers: { "content-type": "audio/webm" }, body: new Blob(["sound"]) })).json();
    const heard = await db.action(api.voice.preferences, { guest: bob, storageId });
    expect(heard).toMatchObject({ interests: ["gardens", "street food"], foodNeeds: "vegetarian" });
    const calls = (await stats()).seen.filter((c) => c.path.includes("assemblyai"));
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    await expect(db.action(api.voice.question, { guest: bob, storageId })).rejects.toThrow();
  });

  it("never shows one member another's budget", async () => {
    const wishes = { tripId, interests: ["gardens"], pace: "easy" as const, foodNeeds: "" };
    await db.mutation(api.planning.savePreferences, { guest: alice, ...wishes, dailyLimit: 5000 });
    await db.mutation(api.planning.savePreferences, { guest: bob, ...wishes, dailyLimit: 317 });
    const seenByAlice = JSON.stringify(await trip(alice));
    expect(seenByAlice).not.toContain("317");
    expect((await trip(alice))!.members.every((m) => m.answered)).toBe(true);
    expect((await trip(bob))!.mine!.dailyLimit).toBe(317);
    // Nobody without a membership can read or change anything.
    expect(await db.query(api.trips.get, { guest: "x".repeat(64), tripId })).toBeNull();
    await expect(db.mutation(api.planning.savePreferences, { guest: eve, ...wishes })).rejects.toThrow(/not on this trip/);
    await expect(db.mutation(api.checkins.uploadUrl, { guest: eve, tripId })).rejects.toThrow(/not on this trip/);
  });

  it("builds plans within the lowest estimate and locks preferences", async () => {
    await expect(db.mutation(api.planning.generate, { guest: bob, tripId })).rejects.toThrow(/organiser/);
    await db.mutation(api.planning.generate, { guest: alice, tripId });
    const state = (await until(() => trip(alice), (t) => !t!.trip.building && t!.plans.length > 0, "plans"))!;
    expect(state.trip.status).toBe("voting");
    for (const plan of state.plans) {
      expect(plan.stops.some((s) => s.stop.kind === "event")).toBe(false);
      expect(plan.currency).toBe("INR");
      expect(plan.estCost!).toBeLessThanOrEqual(317);
    }
    const sent = (await stats()).seen.filter((c) => c.path.includes("fireworks")).map((c) => c.body).join();
    expect(sent).not.toContain("317");
    await expect(db.mutation(api.planning.savePreferences, { guest: bob, tripId, interests: [], pace: "full", foodNeeds: "", dailyLimit: 1 })).rejects.toThrow(/locked/);
  });

  it("counts one vote per member and lets the organiser lock a plan", async () => {
    const planId = (await trip(alice))!.plans[0]._id;
    await db.mutation(api.planning.vote, { guest: alice, tripId, planId });
    await db.mutation(api.planning.vote, { guest: bob, tripId, planId });
    await db.mutation(api.planning.vote, { guest: bob, tripId, planId });
    expect((await trip(bob))!.plans[0]).toMatchObject({ votes: 2, yours: true });
    await expect(db.mutation(api.planning.choose, { guest: bob, tripId, planId })).rejects.toThrow(/organiser/);
    await db.mutation(api.planning.choose, { guest: alice, tripId, planId });
    const state = (await trip(alice))!;
    expect(state.trip.status).toBe("active");
    expect(state.quests.some((q) => q.type === "main")).toBe(true);
    expect(state.quests.some((q) => q.type === "side")).toBe(true);
    expect(new Set(state.quests.map((q) => q.stop.externalId)).size).toBe(state.quests.length);
  });

  it("lets nobody finish a quest from afar, and never counts one twice", async () => {
    const quest = (await trip(alice))!.quests.find((q) => q.type === "main")!;
    const at = { guest: alice, tripId, questId: quest._id };
    const { radius } = checkinArea(quest.stop)!;
    const north = (metres: number) => ({ lat: quest.stop.lat! + metres / 111_195, lng: quest.stop.lng });
    await expect(db.mutation(api.checkins.checkIn, at)).rejects.toThrow(/Turn on location/);
    await expect(db.mutation(api.checkins.checkIn, { ...at, lat: 0, lng: 0 })).rejects.toThrow(/Get within .* to check in/);
    await expect(db.mutation(api.checkins.checkIn, { ...at, ...north(radius + 20) })).rejects.toThrow(/Get within/);
    expect((await trip(alice))!.me.points).toBe(0);
    expect((await trip(alice))!.quests.find((q) => q._id === quest._id)!.checkins).toEqual([]);
    expect(await db.mutation(api.checkins.checkIn, { ...at, ...north(radius - 20) })).toMatchObject({ method: "verified", gained: 100 });
    // Walked on: nothing more to earn, and no error, so a photo can still be added.
    expect(await db.mutation(api.checkins.checkIn, { ...at, lat: 0, lng: 0 })).toMatchObject({ method: "verified", gained: 0 });
    expect(await db.mutation(api.checkins.checkIn, { ...at, lat: quest.stop.lat, lng: quest.stop.lng })).toMatchObject({ method: "verified", gained: 0 });
    expect((await trip(alice))!.me.points).toBe(100);
    await expect(db.mutation(api.trips.removeQuest, { guest: alice, tripId, questId: quest._id })).rejects.toThrow(/checked in/);
  });

  it("lets anyone on the trip move, add and swap stops, and nobody else", async () => {
    const main = async () => (await trip(alice))!.quests.filter((q) => q.type === "main").sort((a, b) => a.day - b.day || a.order - b.order);
    const before = await main();
    const last = before.at(-1)!;
    const at = { tripId, questId: last._id };
    await expect(db.mutation(api.trips.arrange, { guest: eve, ...at, day: 1, at: 0 })).rejects.toThrow(/not on this trip/);
    await expect(db.mutation(api.trips.arrange, { guest: bob, ...at, day: 9, at: 0 })).rejects.toThrow(/not part of the trip/);
    await db.mutation(api.trips.arrange, { guest: bob, ...at, day: 1, at: 0 });
    expect((await main()).map((q) => q._id)).toEqual([last._id, ...before.slice(0, -1).map((q) => q._id)]);
    expect((await main())[0].day).toBe(1);
    // A side quest given a day joins the main quest.
    const side = (await trip(alice))!.quests.find((q) => q.type === "side")!;
    await db.mutation(api.trips.arrange, { guest: alice, tripId, questId: side._id, day: 2, at: 0 });
    expect((await main()).find((q) => q._id === side._id)).toMatchObject({ day: 2, type: "main" });

    expect(await db.query(api.trips.similar, { guest: eve, ...at })).toEqual([]);
    const others = await db.query(api.trips.similar, { guest: bob, ...at });
    const taken = new Set((await trip(alice))!.quests.map((q) => q.stop.externalId));
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((p) => p.kind === last.stop.kind && !taken.has(p.externalId))).toBe(true);
    await expect(db.mutation(api.trips.swap, { guest: eve, ...at, externalId: others[0].externalId })).rejects.toThrow(/not on this trip/);
    await expect(db.mutation(api.trips.swap, { guest: bob, ...at, externalId: "made-up" })).rejects.toThrow(/no longer listed/);
    await expect(db.mutation(api.trips.swap, { guest: bob, ...at, externalId: before[0].stop.externalId })).rejects.toThrow(/already on the trip/);
    await db.mutation(api.trips.swap, { guest: bob, ...at, externalId: others[0].externalId });
    expect((await main())[0]).toMatchObject({ _id: last._id, day: 1, stop: { externalId: others[0].externalId } });
    const visited = (await trip(alice))!.quests.find((q) => q.checkins.length)!;
    await expect(db.mutation(api.trips.swap, { guest: alice, tripId, questId: visited._id, externalId: others[1].externalId })).rejects.toThrow(/checked in/);
  });

  it("keeps dates fixed while people vote, and lets only the organiser change them", async () => {
    const dates = { tripId, startDate: "2027-01-09", endDate: "2027-01-10" };
    await expect(db.mutation(api.trips.setDates, { guest: bob, ...dates })).rejects.toThrow(/organiser/);
    await db.mutation(api.trips.setDates, { guest: alice, ...dates });
    expect((await trip(alice))!.trip.startDate).toBe("2027-01-09");
    await expect(db.mutation(api.trips.setDates, { guest: alice, ...dates, endDate: "2027-01-01" })).rejects.toThrow(/valid dates/);
  });

  it("stops an old invite link after a reset", async () => {
    const old = (await trip(alice))!.trip.inviteCode;
    await db.mutation(api.trips.resetInvite, { guest: alice, tripId });
    await expect(db.mutation(api.trips.join, { guest: eve, inviteCode: old })).rejects.toThrow(/no longer works/);
  });

  it("lets a friend leave with their data, and the organiser delete the trip", async () => {
    await expect(db.mutation(api.trips.leave, { guest: eve, tripId })).rejects.toThrow(/not on this trip/);
    await db.mutation(api.trips.leave, { guest: bob, tripId });
    expect(await trip(bob)).toBeNull();
    expect((await trip(alice))!.members.map((m) => m.name)).toEqual(["Asha"]);
    await db.mutation(api.trips.leave, { guest: alice, tripId });
    expect(await trip(alice)).toBeNull();
    expect(await db.query(api.trips.mine, { guest: alice })).toEqual([]);
  });
});

// The browser cannot sign in to WorkOS in a test, so the Convex CLI supplies the identity.
describe("straight from the map", () => {
  const dana = "d".repeat(64);
  let roam: Id<"trips">;
  let questId: Id<"quests">;
  const today = new Date().toISOString().slice(0, 10);

  it("starts a free-roaming adventure with the first side quest, and adds the next to it", async () => {
    await db.mutation(api.users.save, { guest: dana, name: "Dana" });
    const { places, city } = (await db.query(api.cities.get, { key: cityKey }))!;
    expect(city.lat).toBeTypeOf("number");
    const [first, second] = places.filter((p) => p.lat !== undefined && p.kind === "sight");
    const one = await db.mutation(api.trips.accept, { guest: dana, cityKey, externalId: first.externalId });
    expect(await db.mutation(api.trips.accept, { guest: dana, cityKey, externalId: first.externalId })).toEqual(one);
    const two = await db.mutation(api.trips.accept, { guest: dana, cityKey, externalId: second.externalId });
    expect(two.tripId).toBe(one.tripId);
    ({ tripId: roam, questId } = one);
    expect(await db.query(api.trips.mine, { guest: dana })).toMatchObject([{ roam: true, status: "active", quests: 2, done: 0 }]);
    await expect(db.mutation(api.trips.accept, { guest: dana, cityKey, externalId: "made up" })).rejects.toThrow("no longer listed");
  });

  it("finds the way along streets, storing only routes between stops", async () => {
    const quest = (await db.query(api.trips.get, { guest: dana, tripId: roam }))!.quests[0];
    const stop = { lat: quest.stop.lat!, lng: quest.stop.lng! };
    const from = { lat: stop.lat + 0.004, lng: stop.lng + 0.003 };
    const calls = async () => (await stats()).seen.filter((s) => s.path.endsWith("/routing")).length;
    const before = await calls();
    const route = await db.action(api.routes.between, { guest: dana, from, stops: [stop], mode: "walk" });
    expect(route).toMatchObject({ metres: 900, seconds: 660 });
    expect(route!.line.length % 2).toBe(0);
    expect(route!.steps[1].text).toContain("Turn right");
    await db.action(api.routes.between, { guest: dana, from, stops: [stop], mode: "walk" });
    expect(await calls()).toBe(before + 2); // where someone stands is never kept
    await db.action(api.routes.between, { guest: dana, stops: [from, stop], mode: "walk" });
    await db.action(api.routes.between, { guest: dana, stops: [from, stop], mode: "walk" });
    expect(await calls()).toBe(before + 3);
  });

  it("joins a day's stops, walking what is close and driving the rest", async () => {
    const a = { lat: 12.9716, lng: 77.5946 };
    const near = { lat: 12.9756, lng: 77.5946 };
    const far = { lat: 13.05, lng: 77.6 };
    const day = await db.action(api.routes.day, { guest: dana, stops: [a, near, far, { lat: 28.6, lng: 77.2 }] });
    expect(day.legs.map((l) => l?.mode)).toEqual(["walk", "drive", undefined]);
    expect(day.legs[0]).toEqual({ mode: "walk", metres: 900, seconds: 660 });
    expect(day.line.length).toBeGreaterThan(8);
    expect(await db.action(api.routes.day, { guest: dana, stops: [a] })).toEqual({ legs: [], line: [] });
    await expect(db.action(api.routes.day, { stops: [a, near] })).rejects.toThrow();
  });

  it("gives no route when it is too far, impossible, or nobody is signed in", async () => {
    const stop = { lat: 12.97, lng: 77.59 };
    expect(await db.action(api.routes.between, { guest: dana, from: { lat: 28.6, lng: 77.2 }, stops: [stop], mode: "walk" })).toBeNull();
    expect(await db.action(api.routes.between, { guest: dana, from: { lat: 0, lng: 0 }, stops: [{ lat: 0.01, lng: 0 }], mode: "walk" })).toBeNull();
    await expect(db.action(api.routes.between, { from: stop, stops: [stop], mode: "walk" })).rejects.toThrow();
  });

  it("counts real check-ins in the passport", async () => {
    expect(await db.query(api.users.passport, { guest: dana })).toMatchObject({ count: { total: 0 }, cities: [] });
    const quest = (await db.query(api.trips.get, { guest: dana, tripId: roam }))!.quests.find((q) => q._id === questId)!;
    await db.mutation(api.checkins.checkIn, { guest: dana, tripId: roam, questId, lat: quest.stop.lat, lng: quest.stop.lng, day: today });
    const passport = (await db.query(api.users.passport, { guest: dana }))!;
    expect(passport.count).toMatchObject({ total: 1, verified: 1, side: 1, sight: 1, finished: 0 });
    expect(passport.cities).toMatchObject([{ key: cityKey, visits: 1 }]);
    // 40 for the side quest, plus whatever of today's challenges it finished, paid once.
    const { challenges, streak, playedToday } = (await db.query(api.users.today, { guest: dana, day: today }))!;
    const bonus = challenges.filter((c) => c.have >= c.need).reduce((n, c) => n + c.xp, 0);
    expect({ streak, playedToday }).toEqual({ streak: 1, playedToday: true });
    expect((await db.query(api.users.me, { guest: dana }))!.points).toBe(40 + bonus);
    const again = await db.mutation(api.checkins.checkIn, { guest: dana, tripId: roam, questId, lat: quest.stop.lat, lng: quest.stop.lng, day: today });
    expect(again).toMatchObject({ gained: 0, dailies: [] });
    expect((await db.query(api.users.me, { guest: dana }))!.points).toBe(40 + bonus);
    expect(await db.query(api.users.passport, { guest: "x".repeat(64) })).toBeNull();
  });

  it("shares a position only with the crew, only while asked to", async () => {
    const at = { lat: 12.97, lng: 77.59 };
    const { inviteCode } = (await db.query(api.trips.get, { guest: dana, tripId: roam }))!.trip;
    await db.mutation(api.trips.join, { guest: bob, inviteCode });
    // An update without a start does nothing.
    expect(await db.mutation(api.crew.share, { guest: dana, tripId: roam, ...at, start: false })).toBeNull();
    await db.mutation(api.crew.share, { guest: dana, tripId: roam, ...at, start: true });
    await db.mutation(api.crew.share, { guest: dana, tripId: roam, lat: 12.98, lng: 77.6, start: false });
    expect(await db.query(api.crew.where, { guest: bob, tripId: roam })).toMatchObject([{ name: "Dana", lat: 12.98, you: false }]);
    expect(await db.query(api.crew.where, { guest: eve, tripId: roam })).toEqual([]);
    expect(await db.query(api.crew.where, { tripId: roam })).toEqual([]);
    await expect(db.mutation(api.crew.share, { guest: eve, tripId: roam, ...at, start: true })).rejects.toThrow(/not on this trip/);
    await db.mutation(api.crew.stop, { guest: dana });
    expect(await db.query(api.crew.where, { guest: bob, tripId: roam })).toEqual([]);
    await db.mutation(api.trips.leave, { guest: bob, tripId: roam });
  });

  it("becomes a trip to plan once it has dates", async () => {
    await db.mutation(api.trips.setDates, { guest: dana, tripId: roam, startDate: "2027-03-01", endDate: "2027-03-02" });
    const { trip: now, quests } = (await db.query(api.trips.get, { guest: dana, tripId: roam }))!;
    expect(now).toMatchObject({ status: "planning", startDate: "2027-03-01" });
    expect(now.roam).toBeUndefined();
    // The place already visited keeps its points; the one saved for later is now wanted in the plan.
    expect(quests.map((q) => q.type).sort()).toEqual(["main", "side"]);
    const [seen, wanted] = [quests.find((q) => q.type === "side")!, quests.find((q) => q.type === "main")!];
    await db.mutation(api.planning.generate, { guest: dana, tripId: roam });
    const { plans } = (await until(() => db.query(api.trips.get, { guest: dana, tripId: roam }), (t) => t!.plans.length > 0, "plans"))!;
    for (const plan of plans) {
      const ids = plan.stops.map((s) => s.stop.externalId);
      expect(ids).toContain(wanted.stop.externalId);
      expect(ids).not.toContain(seen.stop.externalId);
    }
  });
});

describe("signed-in users", () => {
  const who = (subject: string) => JSON.stringify({ subject, issuer: "https://api.workos.com/", name: subject });
  const call = <T>(subject: string, fn: string, args: object): T => {
    const out = execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "run", fn, JSON.stringify(args), "--identity", who(subject)], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    return (out ? JSON.parse(out) : null) as T;
  };

  it("plans and shares a trip without any guest token", () => {
    call("user_a", "users:save", { name: "Signed A" });
    call("user_b", "users:save", { name: "Signed B" });
    expect(call("user_a", "users:me", {})).toEqual({ name: "Signed A", points: 0 });

    const id = call<string>("user_a", "trips:create", { cityKey, startDate: "2027-01-02", endDate: "2027-01-03" });
    const made = call<{ trip: { inviteCode: string } }>("user_a", "trips:get", { tripId: id });
    expect(call("user_b", "trips:get", { tripId: id })).toBeNull();
    call("user_b", "trips:join", { inviteCode: made.trip.inviteCode });
    const joined = call<{ members: { name: string }[] }>("user_b", "trips:get", { tripId: id });
    expect(joined.members.map((m) => m.name)).toEqual(["Signed A", "Signed B"]);
  });

  it("goes by the signed-in identity even if a guest token is also sent", () => {
    expect(call("user_a", "users:me", { guest: alice })).toEqual({ name: "Signed A", points: 0 });
  });
});
