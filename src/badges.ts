import type { FunctionReturnType } from "convex/server";
import type { api } from "../convex/_generated/api";
import type { ToyName } from "./ui";

export type Passport = NonNullable<FunctionReturnType<typeof api.users.passport>>;
export type Badge = { id: string; name: string; how: string; toy: ToyName; have: number; need: number };

/** Every badge is counted from real check-ins. */
export function badgesOf({ count, cities }: Passport): Badge[] {
  return [
    { id: "first", name: "First steps", how: "Check in once", toy: "compass", have: count.total, need: 1 },
    { id: "spot", name: "On the spot", how: "Check in right at the place", toy: "flag", have: count.verified, need: 1 },
    { id: "sight", name: "Sightseer", how: "See 5 sights", toy: "sight", have: count.sight, need: 5 },
    { id: "food", name: "Good taste", how: "Eat at 5 places", toy: "food", have: count.food, need: 5 },
    { id: "activity", name: "Up for it", how: "Try 3 activities", toy: "activity", have: count.activity, need: 3 },
    { id: "event", name: "Right on time", how: "Make it to an event", toy: "event", have: count.event, need: 1 },
    { id: "side", name: "Side tracked", how: "Finish 10 side quests", toy: "coin", have: count.side, need: 10 },
    { id: "chest", name: "Main quest", how: "Finish every main stop of a trip", toy: "chest", have: count.finished, need: 1 },
    { id: "cities", name: "City hopper", how: "Check in in 2 cities", toy: "suitcase", have: cities.length, need: 2 },
  ];
}
export const isWon = (b: Badge) => b.have >= b.need;
