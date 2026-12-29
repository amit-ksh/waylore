import { describe, expect, it } from "vitest";
import { byNearest, metres } from "../../convex/lib/geo";
import { buildPlans, matches, mixed, sideQuests, tripDays, type Candidate } from "../../convex/lib/planner";

const place = (id: string, kind: Candidate["stop"]["kind"], lng: number, hearts = 0, name = id): Candidate => ({
  stop: { externalId: id, name, kind, lat: 12.97, lng },
  hearts,
});
const all = [
  place("a", "sight", 77.59, 0, "Palace"),
  place("b", "sight", 77.6, 0, "Rose Garden"),
  place("c", "food", 77.61, 0, "Dosa Corner"),
  place("d", "food", 77.62, 0, "Coffee House"),
  place("e", "activity", 77.63, 2, "Boat Club"),
  place("f", "sight", 77.7, 0, "Temple"),
];
const wishes = { interests: ["gardens"], pace: "easy" as const };
const ids = (p: ReturnType<typeof buildPlans>[number]) => p.stops.map((s) => s.stop.externalId);

describe("distance", () => {
  it("is zero for one point and unknown without coordinates", () => {
    expect(metres(all[0].stop, all[0].stop)).toBe(0);
    expect(metres({}, all[0].stop)).toBe(Infinity);
  });
  it("orders stops by nearest neighbour", () => {
    expect(byNearest([all[0].stop, all[4].stop, all[1].stop]).map((s) => s.externalId)).toEqual(["a", "b", "e"]);
  });
});

describe("planner", () => {
  it("counts days inclusively and caps them", () => {
    expect(tripDays("2027-01-02", "2027-01-03")).toBe(2);
    expect(tripDays("2027-01-02", "2027-02-20")).toBe(5);
    expect(tripDays("x", "y")).toBe(1);
  });
  it("puts hearted and matching places in the first plan", () => {
    const [first] = buildPlans(all, wishes, 1);
    expect(ids(first)).toEqual(expect.arrayContaining(["e", "b"]));
    expect(first.reasons.join(" ")).toContain("gardens");
  });
  it("leaves a place far outside the city out unless the crew hearts it", () => {
    const far = { stop: { externalId: "far", name: "Rose Park", kind: "sight" as const, lat: 12.75, lng: 77.57, url: "https://x.org" }, hearts: 0 };
    expect(ids(buildPlans([...all, far], wishes, 1)[0])).not.toContain("far");
    expect(ids(buildPlans([...all, { ...far, hearts: 3 }], wishes, 1)[0])).toContain("far");
  });
  it("puts a hand-picked place in every plan, even far away, unhearted and unpriced", () => {
    const far = { stop: { externalId: "far", name: "Hill Fort", kind: "sight" as const, lat: 12.75, lng: 77.57 }, hearts: 0, picked: true };
    const plans = buildPlans([...all, far], { ...wishes, lowestLimit: 400 }, 2, { a: 100, b: 100, c: 100, d: 100, e: 100, f: 100 });
    expect(plans.length).toBeGreaterThan(1);
    for (const plan of plans) {
      expect(ids(plan)).toContain("far");
      expect(plan.estCost).toBeUndefined();
      expect(plan.reasons.join()).not.toContain("private limit");
    }
  });
  it("keeps each day in one part of the city, with a meal", () => {
    const at = (id: string, lat: number, lng: number, kind: Candidate["stop"]["kind"] = "sight"): Candidate => ({ stop: { externalId: id, name: id, kind, lat, lng, url: "https://x.org" }, hearts: 0 });
    const north = [at("n1", 13.05, 77.6), at("n2", 13.052, 77.602), at("nf", 13.051, 77.601, "food")];
    const south = [at("s1", 12.93, 77.6), at("s2", 12.932, 77.602), at("sf", 12.931, 77.601, "food")];
    const [plan] = buildPlans([north[0], south[0], north[2], south[1], north[1], south[2]], wishes, 2);
    for (const day of [1, 2]) {
      const names = plan.stops.filter((s) => s.day === day).map((s) => s.stop.externalId);
      expect(new Set(names.map((n) => n[0])).size).toBe(1);
      expect(names.some((n) => n.endsWith("f"))).toBe(true);
    }
  });
  it("prefers a landmark many pages mention to an unknown park", () => {
    const place = (id: string, name: string, extra: object): Candidate => ({ stop: { externalId: id, name, kind: "sight", lat: 12.97, lng: 77.59, ...extra }, hearts: 0 });
    const list = [place("x1", "Office Park", {}), place("x2", "Circle Park", {}), place("x3", "Corner Park", {}), { ...place("big", "Cubbon Park", { url: "https://x.org" }), fame: 4 }, { ...place("hall", "Vidhana Soudha", { url: "https://x.org" }), fame: 5 }];
    expect(ids(buildPlans(list, wishes, 1)[0]).slice().sort()).toEqual(expect.arrayContaining(["big", "hall"]));
  });
  it("never repeats a stop across days", () => {
    for (const plan of buildPlans(all, wishes, 2)) expect(new Set(ids(plan)).size).toBe(plan.stops.length);
  });
  it("keeps every day within the lowest limit and skips places with no estimate", () => {
    const costs = { a: 300, b: 100, c: 200, d: 200, e: 900 };
    const plans = buildPlans(all, { ...wishes, lowestLimit: 500 }, 1, costs);
    expect(plans.length).toBeGreaterThan(0);
    for (const plan of plans) {
      expect(ids(plan).reduce((sum, id) => sum + costs[id as keyof typeof costs], 0)).toBeLessThanOrEqual(500);
      expect(ids(plan)).not.toContain("f");
    }
  });
  it("returns nothing when nothing is affordable", () => {
    expect(buildPlans(all, { ...wishes, lowestLimit: 1 }, 1, { a: 5 })).toEqual([]);
  });
  it("returns nothing for no places", () => {
    expect(buildPlans([], wishes, 2)).toEqual([]);
  });
});

describe("interests", () => {
  const match = (name: string, interests: string[], quote = "") => matches({ externalId: name, name, kind: "sight", quote }, interests);
  it("understands what people mean", () => {
    expect(match("Cubbon Park", ["gardens"])).toEqual(["gardens"]);
    expect(match("Bangalore Fort", ["history", "museums"])).toEqual(["history"]);
    expect(match("Gandhi Bazaar", ["shopping"])).toEqual(["shopping"]);
    expect(match("Lalbagh", ["nature"], "Probably the most popular parks to visit.")).toEqual(["nature"]);
  });
  it("does not match on part of a word", () => {
    expect(match("Parking lot", ["gardens"])).toEqual([]);
    expect(match("Smart Tower", ["art"])).toEqual([]);
  });
});

describe("a city with many places", () => {
  const many = Array.from({ length: 60 }, (_, i) =>
    place(`p${i}`, (["sight", "food", "activity"] as const)[i % 3], 77.5 + (i % 20) * 0.01, i % 11 === 0 ? 1 : 0, `Place ${i}`),
  );
  it("offers three different plans", () => {
    const plans = buildPlans(many, wishes, 2);
    expect(plans.map((p) => p.title)).toEqual(["Crew favourites", "Food trail", "Something different"]);
    expect(new Set(plans.map((p) => ids(p).sort().join())).size).toBe(3);
  });
  it("makes the third plan genuinely different", () => {
    const [first, second, third] = buildPlans(many, wishes, 2).map(ids);
    expect(third.filter((id) => first.includes(id) || second.includes(id))).toEqual([]);
  });
  it("mixes kinds among side quests", () => {
    const main = [many[0].stop];
    const side = sideQuests(many.map((c) => c.stop), main, () => 0, 100_000);
    expect(side).toHaveLength(6);
    for (const kind of ["sight", "food", "activity"]) expect(side.filter((s) => s.kind === kind)).toHaveLength(2);
    expect(side.map((s) => s.externalId)).not.toContain(main[0].externalId);
  });
  it("lists web ideas first and then takes turns by kind", () => {
    const list = mixed([...many.map((c) => c.stop), { ...many[5].stop, externalId: "w", name: "Zoo", url: "https://x.org" }]);
    expect(list[0].externalId).toBe("w");
    expect(new Set(list.slice(1, 4).map((p) => p.kind)).size).toBe(3);
  });
  it("keeps a single food stop a day outside the food trail", () => {
    for (const plan of buildPlans(many, wishes, 2).filter((p) => p.title !== "Food trail"))
      for (const day of [1, 2]) expect(plan.stops.filter((s) => s.day === day && s.stop.kind === "food").length).toBeLessThanOrEqual(1);
  });
});
