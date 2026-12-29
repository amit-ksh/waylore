import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { motion } from "motion/react";
import { api } from "../convex/_generated/api";
import { badgesOf, isWon } from "./badges";
import { Hud } from "./Hud";
import { go, levelOf } from "./lib";
import { Panel } from "./Panel";
import { useSession } from "./session";
import { Today } from "./Today";
import { SignInCard } from "./Trips";
import { Logo, Photo, Pip, Ring, Toy, useToast } from "./ui";
import { useScene, type Pin } from "./world/scene";

/** The passport: level, badges and city stamps, all from real check-ins. */
export default function Me() {
  const session = useSession();
  const toast = useToast();
  const { data } = useQuery(convexQuery(api.users.passport, session.ready ? session.auth : "skip"));
  const { data: known } = useQuery(convexQuery(api.cities.recent, {}));
  const been = data?.cities ?? [];
  const pins = (known ?? []).flatMap((c): Pin[] => (c.lat !== undefined && c.lng !== undefined && been.some((b) => b.key === c.key) ? [{ id: c.key, name: c.name, lat: c.lat, lng: c.lng, kind: "city", photo: c.photo, rank: 1 }] : []));
  useScene({ place: null, pins, onPick: (key) => go(`/explore?city=${encodeURIComponent(key)}`) }, [pins.map((p) => p.id).join()]);
  const { level, title, left, progress } = levelOf(session.points);
  const badges = data ? badgesOf(data) : [];

  return (
    <>
      <Hud><Logo /></Hud>
      <Panel label="Passport" fit>
        {!session.ready ? (
          <div className="stack"><h1>Passport</h1><SignInCard text="Sign in to earn XP, collect badges and play with friends." /></div>
        ) : (
          <div className="stack" style={{ gap: 24 }}>
            <section className="card dark stack" style={{ gap: 14 }}>
              <div className="row" style={{ gap: 16 }}>
                <Ring value={progress} size={96}><Pip size={74} /></Ring>
                <div className="grow">
                  <h1 className="clip">{session.name}</h1>
                  <p style={{ fontWeight: 600, color: "var(--lime)" }}>Level {level}, {title}</p>
                  <p className="small" style={{ opacity: 0.88 }}>{session.points} XP, {left} to level {level + 1}</p>
                </div>
              </div>
            </section>
            <Today />
            <section>
              <div className="section-head"><h2>Badges</h2><span className="small quiet">{badges.filter(isWon).length} of {badges.length}</span></div>
              <ul className="badges">
                {badges.map((b, i) => (
                  <motion.li key={b.id} className={`badge ${isWon(b) ? "won" : ""}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                    <Toy name={b.toy} size={56} />
                    <h3 style={{ fontSize: 15 }}>{b.name}</h3>
                    <span className="quiet" style={{ fontSize: 13, lineHeight: 1.25, color: isWon(b) ? "var(--ink)" : undefined }}>{isWon(b) ? "Earned" : b.need > 1 && b.have ? `${b.have} of ${b.need}` : b.how}</span>
                  </motion.li>
                ))}
              </ul>
            </section>
            {been.length > 0 && (
              <section>
                <div className="section-head"><h2>City stamps</h2></div>
                <ul className="rows">
                  {been.map((c) => (
                    <li key={c.key}>
                      <button className="open" onClick={() => go(`/explore?city=${encodeURIComponent(c.key)}`)}>
                        <span className="tile" style={{ width: 54, height: 54 }}><Photo photo={c.photo} kind="suitcase" /></span>
                        <span className="grow"><h3>{c.name}</h3><span className="small quiet">{c.visits} {c.visits === 1 ? "quest" : "quests"} done</span></span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <form
              className="label"
              onSubmit={(e) => {
                e.preventDefault();
                session.rename(String(new FormData(e.currentTarget).get("name")));
                toast({ text: "Name saved" });
              }}
            >
              <label htmlFor="your-name">Your name, as your crew sees it</label>
              <span className="field">
                <input id="your-name" name="name" defaultValue={session.name} maxLength={40} required autoComplete="given-name" />
                <button className="round dark" style={{ width: "auto", borderRadius: 15, padding: "0 16px", fontWeight: 700 }}>Save</button>
              </span>
            </form>
            {session.workos ? <button className="btn soft full" onClick={session.signOut}>Sign out</button> : <p className="small quiet">Your quests are kept with this browser. Clearing its data removes your access to them.</p>}
          </div>
        )}
      </Panel>
    </>
  );
}
