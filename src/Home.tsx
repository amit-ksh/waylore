import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import CitySearch from "./CitySearch";
import { datesText, go } from "./lib";
import { useSession } from "./session";
import { Credit, Icon, Logo, Photo, Ring, Tile } from "./ui";

export default function Home() {
  const session = useSession();
  const { data: trips } = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip"));
  const { data: cities } = useQuery(convexQuery(api.cities.recent, {}));
  const active = trips?.find((t) => t.status === "active");
  const { data: trip } = useQuery(convexQuery(api.trips.get, active ? { ...session.auth, tripId: active._id } : "skip"));
  const cover = trips?.find((t) => t.photo)?.photo ?? cities?.find((c) => c.photo)?.photo;
  const returning = Boolean(trips?.length);
  const others = cities?.filter((c) => !trips?.some((t) => t.cityKey === c.key)) ?? [];

  const left = trip?.quests.filter((q) => !q.checkins.some((c) => c.yours)) ?? [];
  const next = left.find((q) => q.type === "main") ?? left[0];
  const done = trip ? trip.quests.length - left.length : 0;

  return (
    <main className="page stack wide">
      <section className="photo cover on-photo">
        <Photo photo={cover} big eager />
        <div className="row apart">
          <Logo />
          {!session.ready && session.workos && <button className="btn small dark" onClick={session.signIn}>Sign in</button>}
        </div>
        <div className="stack" style={{ maxWidth: 520, gap: 18 }}>
          <h1>{returning ? "Where to next?" : "Plan together, then play the city."}</h1>
          <CitySearch />
          <Credit photo={cover} />
        </div>
      </section>

      {trip && next && (
        <section>
          <div className="section-head"><h2>Next stop</h2></div>
          <button className="card row" style={{ width: "100%", gap: 16 }} onClick={() => go(`/trip/${active!._id}?tab=quest`)}>
            <Ring value={done / trip.quests.length} size={76}><strong style={{ fontSize: 18 }}>{done}/{trip.quests.length}</strong></Ring>
            <span className="grow">
              <span className="small quiet">{trip.trip.name} · Day {next.day}</span>
              <h3 style={{ fontSize: 20 }}>{next.stop.name}</h3>
            </span>
            <Tile kind={next.stop.kind} photo={next.stop.photo} />
          </button>
        </section>
      )}

      {returning && (
        <section>
          <div className="section-head"><h2>Your trips</h2><button className="link" onClick={() => go("/trips")}>See all</button></div>
          <ul className="rail">
            {trips!.slice(0, 8).map((t) => (
              <li key={t._id} className="photo postcard on-photo">
                <Photo photo={t.photo} />
                <button className="open" onClick={() => go(`/trip/${t._id}`)}>
                  <h3>{t.name}</h3>
                  <span className="small">{datesText(t.startDate, t.endDate)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <section>
          <div className="section-head"><h2>Explored on Waylore</h2></div>
          <ul className="rail">
            {others.map((c) => (
              <li key={c.key} className="photo postcard on-photo">
                <Photo photo={c.photo} />
                <button className="open" onClick={() => go(`/explore?city=${encodeURIComponent(c.key)}`)}>
                  <h3>{c.name}</h3>
                  <span className="small">{c.country}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {trips && !returning && <How />}
      {!session.ready && session.workos && <How />}

      <footer className="small quiet">
        Places © OpenStreetMap contributors, by Geoapify. Photos from Wikimedia Commons, each linked to its author and licence.
      </footer>
    </main>
  );
}

function How() {
  const steps = [
    { icon: "compass", title: "Name a city", text: "See what is worth your time, with the sentence each idea came from." },
    { icon: "people", title: "Agree without the group chat", text: "Everyone says what they want. Budgets stay private. Then you vote." },
    { icon: "route", title: "Play it", text: "Your plan becomes a quest. Reach each stop, check in and collect it." },
  ] as const;
  return (
    <section>
      <div className="section-head"><h2>How it works</h2></div>
      <ol className="steps">
        {steps.map((s) => (
          <li key={s.title}>
            <span className="tile"><Icon name={s.icon} /></span>
            <div><h3>{s.title}</h3><p className="quiet">{s.text}</p></div>
          </li>
        ))}
      </ol>
    </section>
  );
}
