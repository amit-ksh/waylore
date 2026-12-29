// Daily challenges and streaks, as pure rules. The same three challenges for everyone on the same day.
export type Visit = { day: string; kind: string; near: boolean; photo: boolean };
export type Challenge = { id: string; name: string; toy: "sight" | "food" | "activity" | "compass" | "flag" | "coin"; need: number; xp: number };

const count = {
  one: () => true,
  near: (v: Visit) => v.near,
  sight: (v: Visit) => v.kind === "sight",
  food: (v: Visit) => v.kind === "food",
  activity: (v: Visit) => v.kind === "activity",
  photo: (v: Visit) => v.photo,
};
// Each day takes one from every row, so there is always something easy and something to aim for.
const rows: (Challenge & { by: keyof typeof count })[][] = [
  [
    { id: "one", name: "Finish a quest", toy: "compass", need: 1, xp: 15, by: "one" },
    { id: "photo", name: "Take a photo at a quest", toy: "flag", need: 1, xp: 20, by: "photo" },
  ],
  [
    { id: "sight", name: "See a sight", toy: "sight", need: 1, xp: 20, by: "sight" },
    { id: "food", name: "Eat somewhere new", toy: "food", need: 1, xp: 20, by: "food" },
    { id: "activity", name: "Try an activity", toy: "activity", need: 1, xp: 20, by: "activity" },
  ],
  [
    { id: "near2", name: "Check in right at 2 places", toy: "coin", need: 2, xp: 40, by: "near" },
    { id: "three", name: "Finish 3 quests", toy: "coin", need: 3, xp: 40, by: "one" },
  ],
];

const DAY = 86_400_000;
export const isDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day));
const index = (day: string) => Math.floor(Date.parse(day) / DAY);

/** The traveller's own calendar day, accepted only if it is today somewhere on Earth. */
export function trustedDay(claimed: string | undefined, now: number): string {
  const utc = new Date(now).toISOString().slice(0, 10);
  return claimed && isDay(claimed) && Math.abs(index(claimed) - index(utc)) <= 1 ? claimed : utc;
}

export function challengesOf(day: string, visits: Visit[]) {
  const today = visits.filter((v) => v.day === day);
  return rows.map((row, i) => {
    const { by, ...c } = row[(index(day) + i) % row.length];
    return { ...c, have: Math.min(c.need, today.filter(count[by]).length) };
  });
}

/** Days in a row with a finished quest. Yesterday still counts, so a streak is not lost before the day is over. */
export function streakOf(days: string[], today: string): number {
  const have = new Set(days.map(index));
  let at = index(today);
  if (!have.has(at)) at--;
  let n = 0;
  while (have.has(at--)) n++;
  return n;
}
