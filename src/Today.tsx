import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { isoDay } from "./lib";
import { useSession } from "./session";
import { Icon, Toy, Xp } from "./ui";

export function useToday() {
  const session = useSession();
  return useQuery(convexQuery(api.users.today, session.ready ? { ...session.auth, day: isoDay() } : "skip")).data;
}

const words = (streak: number, played: boolean) =>
  !streak ? "Finish a quest today to start a streak" : played ? "See you tomorrow to keep it going" : "Finish a quest today to keep it";

/** Today's three challenges and the streak. */
export function Today() {
  const today = useToday();
  if (!today) return null;
  const { streak, playedToday, challenges } = today;
  return (
    <section className="stack">
      <div className="card streak" style={{ background: "var(--food-soft)" }}>
        <Toy name="flame" size={52} />
        <div><strong>{streak ? `${streak} ${streak === 1 ? "day" : "days"} in a row` : "No streak yet"}</strong><p className="small">{words(streak, playedToday)}</p></div>
      </div>
      <h2>Today's challenges</h2>
      <ul className="rows">
        {challenges.map((c) => (
          <li key={c.id}>
            <span className={`tile ${c.toy}`} style={{ width: 48, height: 48 }}><Toy name={c.toy} size={34} /></span>
            <span className="grow"><h3>{c.name}</h3><span className="small quiet">{c.have >= c.need ? "Done" : `${c.have} of ${c.need}`}</span></span>
            {c.have >= c.need ? <span className="num done"><Icon name="check" /></span> : <Xp n={c.xp} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
