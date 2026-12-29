import { describe, expect, it } from "vitest";
import { challengesOf, streakOf, trustedDay, type Visit } from "../../convex/lib/daily";

const visit = (day: string, extra: Partial<Visit> = {}): Visit => ({ day, kind: "sight", near: true, photo: false, ...extra });

describe("streaks", () => {
  it("counts days in a row, across months, once each", () => {
    expect(streakOf(["2027-01-01", "2026-12-31", "2026-12-31", "2026-12-30", "2026-12-28"], "2027-01-01")).toBe(3);
  });
  it("keeps yesterday's streak until today is over, then lets go", () => {
    expect(streakOf(["2026-12-31", "2026-12-30"], "2027-01-01")).toBe(2);
    expect(streakOf(["2026-12-31", "2026-12-30"], "2027-01-02")).toBe(0);
    expect(streakOf([], "2027-01-01")).toBe(0);
  });
});

describe("daily challenges", () => {
  it("gives three different ones, the same for everyone that day", () => {
    const a = challengesOf("2027-01-01", []);
    expect(new Set(a.map((c) => c.id)).size).toBe(3);
    expect(challengesOf("2027-01-01", [])).toEqual(a);
    expect(challengesOf("2027-01-02", []).map((c) => c.id)).not.toEqual(a.map((c) => c.id));
  });
  it("counts only that day's visits, and never past the goal", () => {
    const many = Array.from({ length: 6 }, () => visit("2027-01-01", { photo: true }));
    expect(challengesOf("2027-01-02", many).every((c) => c.have === 0)).toBe(true);
    expect(challengesOf("2027-01-01", many).every((c) => c.have <= c.need)).toBe(true);
  });
});

describe("the traveller's day", () => {
  const now = Date.parse("2027-01-01T20:00:00Z");
  it("accepts today anywhere on Earth, and nothing else", () => {
    expect(trustedDay("2027-01-02", now)).toBe("2027-01-02");
    expect(trustedDay("2026-12-31", now)).toBe("2026-12-31");
    expect(trustedDay("2026-12-01", now)).toBe("2027-01-01");
    expect(trustedDay("nonsense", now)).toBe("2027-01-01");
    expect(trustedDay(undefined, now)).toBe("2027-01-01");
  });
});
