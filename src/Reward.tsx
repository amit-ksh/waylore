import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { animate, motion, useReducedMotion } from "motion/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { badgesOf, isWon } from "./badges";
import { go, isoDay, levelOf, reason, upload } from "./lib";
import { useSession } from "./session";
import type { TripData } from "./Trip";
import { Icon, Pip, Toy, type ToyName } from "./ui";
import { useHere } from "./world/location";

const colours = ["#ff4f86", "#2f9bff", "#7a55f5", "#ff7a2f", "#10130f", "#ffffff"];

export type Daily = { id: string; name: string; xp: number; toy: ToyName };

/** The moment a quest is done. The numbers are the server's own. */
export default function Reward({ gained: quested, verified, before, had, dailies, streak, quest, tripId, cityKey, onClose }: { gained: number; verified: boolean; before: number; had: string[]; dailies: Daily[]; streak: number; quest: TripData["quests"][number]; tripId: Id<"trips">; cityKey: string; onClose: () => void }) {
  const session = useSession();
  const gained = quested + dailies.reduce((n, d) => n + d.xp, 0);
  const here = useHere();
  const calm = useReducedMotion();
  const ref = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState(calm ? gained : 0);
  const { data: passport } = useQuery(convexQuery(api.users.passport, session.auth));
  const fresh = passport ? badgesOf(passport).filter((b) => isWon(b) && !had.includes(b.id)) : [];
  const was = levelOf(before);
  const now = levelOf(before + shown);
  const up = levelOf(before + gained).level > was.level;
  const bits = useMemo(() => Array.from({ length: 42 }, (_, i) => ({ left: `${(i * 37) % 100}%`, background: colours[i % colours.length], "--t": `${2.4 + ((i * 7) % 12) / 7}s`, "--w": `${((i * 13) % 14) / 14}s`, "--x": `${((i * 29) % 160) - 80}px`, "--spin": `${((i * 53) % 900) - 450}deg` }) as React.CSSProperties), []);

  useEffect(() => {
    ref.current!.showModal();
    if (calm) return;
    const count = animate(0, gained, { duration: 1.3, delay: 0.5, ease: "easeOut", onUpdate: (n) => setShown(Math.round(n)) });
    return () => count.stop();
  }, []);

  const uploadUrl = useConvexMutation(api.checkins.uploadUrl);
  const checkIn = useConvexMutation(api.checkins.checkIn);
  const photo = useMutation({
    mutationFn: async (file: File) => {
      const photoId = (await upload(await uploadUrl({ ...session.auth, tripId }), file)) as Id<"_storage">;
      return await checkIn({ ...session.auth, tripId, questId: quest._id, day: isoDay(), ...(here ?? {}), photoId });
    },
  });

  return (
    <dialog ref={ref} className="reward" aria-labelledby="reward-title" onClose={onClose}>
      <div className="rays" aria-hidden="true" />
      {gained > 0 && !calm && <div className="bits" aria-hidden="true">{bits.map((style, i) => <i key={i} style={style} />)}</div>}
      <div className="reward-in">
        <motion.div initial={calm ? false : { scale: 0.3, y: 80 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 13 }}><Pip pose={gained ? "cheer" : "wave"} size={210} /></motion.div>
        <div className="stack" style={{ gap: 6 }}>
          <h1 id="reward-title" style={{ fontSize: 34 }}>{gained ? (up ? `Level ${levelOf(before + gained).level}!` : "Quest done!") : "Already counted"}</h1>
          <p style={{ fontSize: 18, fontWeight: 550 }}>{gained ? (verified ? `You really were at ${quest.stop.name}.` : `${quest.stop.name} is marked visited.`) : `Check in within 150 metres of ${quest.stop.name} to earn more.`}</p>
        </div>
        {gained > 0 && (
          <div className="card dark stack" style={{ width: "min(100%, 360px)", gap: 12, padding: 18 }}>
            <div className="row" style={{ justifyContent: "center", fontSize: 38, fontWeight: 800, lineHeight: 1 }} aria-label={`${gained} XP`}><Toy name="coin" size={46} /> +{shown} XP</div>
            <div className="bar" style={{ "--track": "rgb(255 255 255 / .2)", "--fill": "var(--lime)" } as React.CSSProperties}><span style={{ width: `${now.progress * 100}%` }} /></div>
            <p className="small">Level {now.level}, {now.title}. {now.left} XP to the next.</p>
          </div>
        )}
        {streak > 1 && gained > 0 && <p className="row mid"><Toy name="flame" size={30} /> {streak} days in a row</p>}
        {(dailies.length > 0 || fresh.length > 0) && <div className="row wrap" style={{ justifyContent: "center", width: "min(100%, 520px)" }}>
        {dailies.map((d) => (
          <div key={d.id} className="row" style={{ gap: 12, background: "#fff", borderRadius: 22, padding: "8px 20px 8px 12px", textAlign: "left" }}>
            <Toy name={d.toy} size={42} /><span><span className="small">Daily challenge, {d.xp} XP</span><br /><span className="mid">{d.name}</span></span>
          </div>
        ))}
        {fresh.map((b) => (
          <motion.div key={b.id} className="row" style={{ gap: 12, background: "#fff", borderRadius: 22, padding: "10px 20px 10px 12px", textAlign: "left" }} initial={calm ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", delay: calm ? 0 : 1.2, damping: 12 }}>
            <Toy name={b.toy} size={54} /><span><span className="small">New badge</span><br /><span className="mid" style={{ fontSize: 18 }}>{b.name}</span></span>
          </motion.div>
        ))}
        </div>}
        <div className="stack" style={{ width: "min(100%, 360px)", gap: 12, marginTop: 6 }}>
          <button className="btn dark full" onClick={() => { ref.current?.close(); go(`/explore?city=${encodeURIComponent(cityKey)}`); }}>Find another quest</button>
          <label className="btn white full" style={{ cursor: "pointer" }}>
            <Icon name={photo.isSuccess ? "check" : "camera"} /> {photo.isPending ? "Saving your photo" : photo.isSuccess ? `Photo saved${photo.data.dailies.length ? `, +${photo.data.dailies.reduce((n, d) => n + d.xp, 0)} XP` : ""}` : "Add a photo"}
            <input className="sr" type="file" accept="image/*" capture="environment" disabled={photo.isPending} onChange={(e) => e.target.files?.[0] && photo.mutate(e.target.files[0])} />
          </label>
          {photo.isError && <p className="error" role="alert">{reason(photo.error)}</p>}
          <button className="link" style={{ color: "var(--ink)" }} onClick={() => ref.current?.close()}>Open the quest log</button>
        </div>
      </div>
    </dialog>
  );
}
