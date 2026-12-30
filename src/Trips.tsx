import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { Hud, Level } from "./Hud";
import { datesText, go } from "./lib";
import { Panel } from "./Panel";
import { useKept, useSavedCities } from "./offline";
import { useSession } from "./session";
import { Logo, Photo, Ring, Says } from "./ui";
import { useScene, type Pin } from "./world/scene";

const stage = (t: { roam: boolean; status: "planning" | "voting" | "active" }) => (t.roam ? "Free roam" : { planning: "Planning", voting: "Voting", active: "On the quest" }[t.status]);

export default function Trips() {
  const session = useSession();
  const live = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip")).data;
  const data = useKept(session.ready ? "trips" : undefined, live, useSavedCities().length > 0);
  const pins = (data ?? []).flatMap((t): Pin[] => (t.lat === undefined || t.lng === undefined ? [] : [{ id: t._id, name: t.name, lat: t.lat, lng: t.lng, kind: "city", photo: t.photo, rank: 1 }]));
  useScene({ place: null, pins, onPick: (id) => go(`/trip/${id}`) }, [pins.map((p) => p.id).join()]);
  return (
    <>
      <Hud><div className="row apart"><Logo /><Level /></div></Hud>
      <Panel label="Quest log" fit head={<h1>Quest log</h1>}>
        {!session.ready ? (
          <SignInCard text="Sign in and your quests follow you to every device." />
        ) : !data ? (
          <div className="stack" aria-hidden="true"><div className="waiting" style={{ height: 118 }} /><div className="waiting" style={{ height: 118 }} /></div>
        ) : data.length === 0 ? (
          <div className="stack">
            <Says pose="sleep">Nothing here yet. Start a side quest anywhere on the map and I'll keep track of it.</Says>
            <button className="btn" onClick={() => go("/")}>Find a city</button>
          </div>
        ) : (
          <ul className="stack" style={{ gap: 10 }}>
            {data.map((t) => (
              <li key={t._id} className="quest">
                <span className="pic"><Photo photo={t.photo} kind="flag" /></span>
                <button className="open" onClick={() => go(`/trip/${t._id}`)}>
                  <h2 style={{ fontSize: 18 }}>{t.name}</h2>
                  <span className="small quiet">{t.roam ? stage(t) : `${stage(t)}, ${datesText(t.startDate, t.endDate)}`}</span>
                </button>
                <span style={{ alignSelf: "center", marginRight: 14 }}><Ring value={t.quests ? t.done / t.quests : 0} size={54}><strong style={{ fontSize: 14 }}>{t.done}/{t.quests}</strong></Ring></span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

export function SignInCard({ text }: { text: string }) {
  const session = useSession();
  return session.workos ? (
    <div className="stack">
      <Says pose="wave">{text}</Says>
      <button className="btn full" onClick={session.signIn}>Sign in</button>
    </div>
  ) : (
    <div className="waiting" style={{ height: 120 }} />
  );
}
