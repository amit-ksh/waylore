import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { go, shortDate } from "./lib";
import { useSession } from "./session";
import Shell, { SignInNeeded } from "./Shell";

export default function Trips() {
  const session = useSession();
  const { data } = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip"));
  return (
    <Shell active="trips">
      <h1 className="city page-title">Your trips</h1>
      {!session.ready ? (
        <SignInNeeded />
      ) : (
        <>
          <form
            className="glass namebar"
            key={session.name}
            onSubmit={(e) => {
              e.preventDefault();
              session.rename(String(new FormData(e.currentTarget).get("name")));
            }}
          >
            <label>Your name, as your crew sees it<input name="name" defaultValue={session.name} maxLength={40} required /></label>
            <button className="btn">Save</button>
            {session.workos && <button type="button" className="btn soft" onClick={session.signOut}>Sign out</button>}
          </form>
          {data?.length === 0 && (
            <div className="glass empty">
              <p>No trips yet.</p>
              <button className="btn" onClick={() => go("/explore")}>Find a city</button>
            </div>
          )}
          <ul className="triplist">
            {data?.map((t) => (
              <li key={t._id}>
                <button className="glass tripcard" onClick={() => go(`/trip/${t._id}`)}>
                  <b>{t.name}</b>
                  <span className="muted">{shortDate(t.startDate)} to {shortDate(t.endDate)}</span>
                  <span className={`pill ${t.status === "active" ? "green" : "yellow"}`}>{{ planning: "Planning", voting: "Voting", active: "On the quest" }[t.status]}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Shell>
  );
}
