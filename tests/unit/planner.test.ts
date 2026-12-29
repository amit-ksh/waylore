import { describe, expect, it } from "vitest";
import { byNearest, metres } from "../../convex/lib/geo";
import { buildPlans, mixed, sideQuests, tripDays, type Candidate } from "../../convex/lib/planner";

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
