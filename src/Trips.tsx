import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { datesText, go } from "./lib";
import { useSession } from "./session";
import { Photo } from "./ui";

export const stage = { planning: "Planning", voting: "Voting", active: "On the quest" } as const;

export default function Trips() {
  const session = useSession();
  const { data } = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip"));
  return (
    <main className="page stack wide" style={{ paddingTop: 28 }}>
      <h1>Your trips</h1>
      {!session.ready ? (
        <SignInCard text="Sign in to see your trips." />
      ) : !data ? (
        <div className="shots" aria-hidden="true"><div className="waiting shot" /><div className="waiting shot" /></div>
      ) : data.length === 0 ? (
        <section className="photo cover short on-photo" style={{ borderRadius: "var(--r-l)", margin: 0, justifyContent: "flex-end" }}>
          <Photo photo={undefined} />
          <div className="stack">
            <h2 style={{ fontSize: 28 }}>No trips yet</h2>
            <p>Find a city, add a place you like, and your first trip starts there.</p>
            <button className="btn" style={{ justifySelf: "start" }} onClick={() => go("/explore")}>Find a city</button>
          </div>
        </section>
      ) : (
        <ul className="shots">
          {data.map((t) => (
            <li key={t._id} className="photo shot on-photo">
              <Photo photo={t.photo} />
              <button className="open" onClick={() => go(`/trip/${t._id}`)}>
                <h3>{t.name}</h3>
                <small>{datesText(t.startDate, t.endDate)}</small>
              </button>
              <span className={`pill ${t.status === "planning" ? "glass" : "sun"}`}>{stage[t.status]}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export function SignInCard({ text }: { text: string }) {
  const session = useSession();
  return session.workos ? (
    <div className="card stack">
      <p>{text}</p>
      <button className="btn" style={{ justifySelf: "start" }} onClick={session.signIn}>Sign in</button>
    </div>
  ) : (
    <div className="waiting" style={{ height: 120 }} />
  );
}
