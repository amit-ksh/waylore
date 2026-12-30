import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import CitySearch from "./CitySearch";
import { Hud, Level } from "./Hud";
import { go } from "./lib";
import { Panel } from "./Panel";
import { useKept, useOnline, useSavedCities } from "./offline";
import { useSession } from "./session";
import { useToday } from "./Today";
import { Icon, Logo, Photo, Ring, Toy } from "./ui";
import { useScene, type Pin } from "./world/scene";

/** The whole globe, with every city people have explored pinned to it. */
export default function Home() {
  const session = useSession();
  const { data: cities } = useQuery(convexQuery(api.cities.recent, {}));
  const live = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip")).data;
  const trips = useKept(session.ready ? "trips" : undefined, live, useSavedCities().length > 0);
  const open = (key: string) => go(`/explore?city=${encodeURIComponent(key)}`);
  const pins = (cities ?? []).flatMap((c): Pin[] => (c.lat === undefined || c.lng === undefined ? [] : [{ id: c.key, name: c.name, lat: c.lat, lng: c.lng, kind: "city", photo: c.photo, rank: 1 }]));
  useScene({ place: null, pins, onPick: open }, [pins.map((p) => p.id + Boolean(p.photo)).join()]);
  const online = useOnline();
  const saved = useSavedCities();
  const today = useToday();
  const left = today?.challenges.filter((c) => c.have < c.need).length ?? 0;
  const next = trips?.find((t) => t.quests > t.done) ?? trips?.[0];

  return (
    <>
      <Hud>
        <div className="row apart"><Logo /><Level /></div>
      </Hud>
      <Panel label="Where to" fit pip="wave">
        <div className="stack" style={{ gap: 16 }}>
          <h1 style={{ fontSize: 28 }}>Where to next?</h1>
          {online ? <CitySearch /> : <p className="card">You're offline. {saved.length ? "Your saved cities still work." : "Save a city while you're connected, and it opens here without a signal."}</p>}
          {!online && saved.map((c) => <button key={c.key} className="btn full" onClick={() => open(c.key)}>Open {c.name}</button>)}
          {next && (
            <button className="card dark row" style={{ gap: 14, padding: 12 }} onClick={() => go(`/trip/${next._id}`)}>
              <Ring value={next.quests ? next.done / next.quests : 0} size={54}><strong style={{ fontSize: 15 }}>{next.done}/{next.quests}</strong></Ring>
              <span className="grow"><span className="small" style={{ opacity: 0.85 }}>Carry on</span><br /><span className="mid clip" style={{ display: "block", fontSize: 18 }}>{next.name}</span></span>
              <span className="pill lime">Play</span>
            </button>
          )}
          {online && today && (today.streak > 0 || next) && (
            <button className="row" style={{ gap: 10, minHeight: 44 }} onClick={() => go("/me")}>
              <Toy name="flame" size={34} />
              <span className="grow"><span className="mid">{today.streak ? `${today.streak}-day streak` : "Start a streak"}</span><span className="quiet"> · {left ? `${left} ${left === 1 ? "challenge" : "challenges"} left today` : "all challenges done"}</span></span>
              <Icon name="next" />
            </button>
          )}
          {!next && online && <p className="quiet">Name a city and Pip finds the side quests: what to see, taste and try, each one a pin you can walk to.</p>}
          {online && Boolean(cities?.length) && (
            <ul className="row" style={{ overflowX: "auto", scrollbarWidth: "none", margin: "0 -18px", padding: "0 18px" }} aria-label="Cities explored on Waylore">
              {cities!.map((c) => (
                <li key={c.key} style={{ flex: "none" }}>
                  <button className="pill" style={{ padding: "0 16px 0 5px" }} onClick={() => open(c.key)}>
                    <span style={{ width: 34, height: 34, borderRadius: "50%", overflow: "hidden" }}><Photo photo={c.photo} kind="flag" /></span> {c.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </>
  );
}
