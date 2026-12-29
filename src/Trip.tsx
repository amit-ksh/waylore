import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import type { FunctionReturnType } from "convex/server";
import { motion } from "motion/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { go, shortDate } from "./lib";
import { useSession } from "./session";
import Shell, { SignInNeeded } from "./Shell";
import Crew from "./trip/Crew";
import Plans from "./trip/Plans";
import Quests from "./trip/Quests";
import Summary from "./trip/Summary";
import Wishes from "./trip/Wishes";

export type TripData = NonNullable<FunctionReturnType<typeof api.trips.get>>;
export type TabProps = { data: TripData; tripId: Id<"trips"> };

const tabs = { crew: ["Crew", Crew], wishes: ["My wishes", Wishes], plans: ["Plans", Plans], quests: ["Quests", Quests], card: ["Trip card", Summary] } as const;

export default function Trip({ tripId, tab }: { tripId: string; tab: string }) {
  const session = useSession();
  const { data, isPending } = useQuery(convexQuery(api.trips.get, session.ready ? { ...session.auth, tripId } : "skip"));
  const current = tab in tabs ? (tab as keyof typeof tabs) : "crew";
  const Panel = tabs[current][1];

  return (
    <Shell active="trips">
      {!session.ready ? (
        <SignInNeeded />
      ) : isPending ? (
        <div className="glass skeleton" />
      ) : !data ? (
        <div className="glass empty">
          <p>This trip does not exist, or you are not on it.</p>
          <button className="btn" onClick={() => go("/trips")}>Your trips</button>
        </div>
      ) : (
        <>
          <div className="row between page-title">
            <div>
              <h1 className="city">{data.trip.name}</h1>
              <span className="muted">{shortDate(data.trip.startDate)} to {shortDate(data.trip.endDate)}</span>
            </div>
            <button className="btn soft" onClick={() => go(`/explore?city=${encodeURIComponent(data.trip.cityKey)}`)}>Add places</button>
          </div>
          {/* Keeps the current tab visible on narrow screens. */}
          <nav className="row chips tabs" aria-label="Trip" ref={(el) => el?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: "nearest", block: "nearest" })}>
            {Object.entries(tabs).map(([key, [label]]) => (
              <button key={key} className={`chip ${key === current ? "on" : ""}`} aria-current={key === current ? "page" : undefined} onClick={() => go(`/trip/${tripId}?tab=${key}`)}>
                {label}
              </button>
            ))}
          </nav>
          <motion.div key={current} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
            <Panel data={data} tripId={tripId as Id<"trips">} />
          </motion.div>
        </>
      )}
    </Shell>
  );
}
