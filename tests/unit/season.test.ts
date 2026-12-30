import { describe, expect, it } from "vitest";
import { alternatives, buildPlans, daysOf, nudge, rearrange, type Candidate, type Stop } from "../../convex/lib/planner";
import { drivingTime } from "../../convex/lib/geo";
import { averageYear, isWet, monthsIn, vetNotes } from "../../convex/lib/season";

describe("months in a sentence", () => {
  it("fills in ranges, over the new year too", () => {
    expect(monthsIn("The rainy season runs from November to March.")).toEqual([1, 2, 3, 11, 12]);
    expect(monthsIn("Rooms cost most between July and August, and in late December.")).toEqual([7, 8, 12]);
    expect(monthsIn("Oct–Dec is quiet.")).toEqual([10, 11, 12]);
    expect(monthsIn("Go in April, May or September.")).toEqual([4, 5, 9]);
  });
  it("does not take the verb may, or part of a word, for a month", () => {
    expect(monthsIn("You may march on. May be busy. Junes and decals.")).toEqual([]);
  });
});

describe("what pages say about a season", () => {
  const url = "https://a.example/when";
  const pages = [{ url, title: "", text: "Prices are lowest in February and peak in August. The whale sharks arrive in September. It is a lovely place all year. Crowds are thickest in July and August." }];
  const both = "Prices are lowest in February and peak in August.";
  it("keeps only the months the sentence names and the model meant", () => {
    expect(vetNotes([{ topic: "cheap", months: [2, 3], quote: both, url }, { topic: "pricey", months: [8], quote: both, url }], pages).map((n) => [n.topic, n.months])).toEqual([["cheap", [2]], ["pricey", [8]]]);
  });
  it("drops an invented sentence, one with no month, and one that does not make the claim", () => {
    expect(vetNotes([
      { topic: "cheap", months: [5], quote: "Prices halve in May for everyone.", url },
      { topic: "busy", months: [7], quote: "It is a lovely place all year.", url },
      { topic: "cheap", months: [7], quote: "Crowds are thickest in July and August.", url },
      { topic: "nonsense", months: [7], quote: "Crowds are thickest in July and August.", url },
    ], pages)).toEqual([]);
  });
  it("names something to do only as the sentence names it", () => {
    const quote = "The whale sharks arrive in September.";
    expect(vetNotes([{ topic: "do", name: "whale sharks", months: [9], quote, url }], pages)).toHaveLength(1);
    expect(vetNotes([{ topic: "do", name: "manta rays", months: [9], quote, url }], pages)).toEqual([]);
  });
  it("survives a reply of the wrong shape", () => {
    expect(vetNotes("no", pages)).toEqual([]);
    expect(vetNotes([null, {}, { topic: "do" }], pages)).toEqual([]);
  });
});

describe("an average year", () => {
  const time: string[] = [];
  for (let t = Date.UTC(2023, 0, 1); t < Date.UTC(2026, 0, 1); t += 86_400_000) time.push(new Date(t).toISOString().slice(0, 10));
  it("counts wet days and averages temperatures", () => {
    const year = averageYear({ time, temperature_2m_max: time.map(() => 30.4), temperature_2m_min: time.map(() => 20), precipitation_sum: time.map((d) => (d.slice(5, 7) === "01" && Number(d.slice(8)) <= 20 ? 9 : 1)) })!;
    expect(year[0]).toEqual({ low: 20, high: 30, rainDays: 20 });
    expect(year[5].rainDays).toBe(0);
    expect(isWet(year[0], 1)).toBe(true);
    expect(isWet(year[5], 6)).toBe(false);
    expect(isWet(undefined, 6)).toBe(false);
  });
  it("gives nothing rather than half a year", () => {
    expect(averageYear({ time: ["2025-01-01"], temperature_2m_max: [1], temperature_2m_min: [1], precipitation_sum: [1] })).toBeNull();
  });
});

const place = (name: string, kind: Stop["kind"] = "sight", more: Partial<Stop> = {}): Stop => ({ externalId: name, name, kind, lat: 12.97, lng: 77.59, ...more });

describe("a rainy month", () => {
  const some = (n: number, name: string, kind: Stop["kind"]) => Array.from({ length: n }, (_, i): Candidate => ({ stop: place(`${name} ${i}`, kind), hearts: 0 }));
  const candidates = [...some(6, "Beach", "activity"), ...some(6, "Museum", "sight"), ...some(6, "Cafe", "food"), { stop: place("Great Terrace", "sight", { url: "https://a.example", photo: { url: "u", credit: "c" } }), hearts: 0, fame: 4 }];
  const wishes = { interests: [], pace: "easy" as const };
  const inside = (wet?: { rainDays: number; month: number }) => buildPlans(candidates, { ...wishes, wet }, 2)[0];
  it("moves indoors, says why, and still keeps the best known place", () => {
    const plan = inside({ rainDays: 23, month: 1 });
    expect(plan.stops.filter((s) => s.stop.name.startsWith("Museum")).length).toBeGreaterThan(inside().stops.filter((s) => s.stop.name.startsWith("Museum")).length);
    expect(plan.stops.some((s) => s.stop.name === "Great Terrace")).toBe(true);
    expect(plan.reasons.join()).toMatch(/\d indoor stops?, as January has rain on about 23 days/);
    expect(inside().reasons.join()).not.toContain("indoor");
  });
});

describe("editing days", () => {
  const days = [{ id: "a", day: 1 }, { id: "b", day: 1 }, { id: "c", day: 2 }];
  const apply = (id: string, by: -1 | 1, n = 3) => {
    const to = nudge(days, id, by, n);
    return to && rearrange(days, id, to.day, to.at).map((s) => `${s.id}${s.day}`).join(" ");
  };
  it("moves a stop within its day, then into the next or the one before", () => {
    expect(apply("a", 1)).toBe("b1 a1 c2");
    expect(apply("b", 1)).toBe("a1 b2 c2");
    expect(apply("c", -1)).toBe("a1 b1 c1");
    expect(apply("c", 1)).toBe("a1 b1 c3");
  });
  it("stops at both ends of the trip", () => {
    expect(apply("a", -1)).toBeNull();
    expect(apply("c", 1, 2)).toBeNull();
  });
  it("adds a stop that was on no day", () => {
    expect(rearrange(days, "z", 2, 99).map((s) => s.id).join("")).toBe("abcz");
  });
  it("counts days beyond the five a plan fills", () => {
    expect(daysOf("2027-01-01", "2027-01-07")).toBe(7);
    expect(daysOf("x", "y")).toBe(1);
  });
  it("offers others of the same kind, known and near first, never one already taken", () => {
    const near = place("Near");
    const known = place("Known", "sight", { url: "https://a.example", lat: 12.98 });
    const far = place("Far", "sight", { lat: 13.4 });
    const list = alternatives([near, known, far, place("Taken"), place("Cafe", "food")], place("Old"), new Set(["Taken", "Old"]));
    expect(list.map((p) => p.name)).toEqual(["Known", "Near", "Far"]);
    expect(list[1].gap).toBe(0);
  });
});

it("does not promise a drive through town at motorway speed", () => {
  expect(drivingTime(2500, 120)).toBe(357);
  expect(drivingTime(34_000, 1500)).toBe(3429);
  // A slower figure from the map service stands.
  expect(drivingTime(2500, 900)).toBe(900);
});
