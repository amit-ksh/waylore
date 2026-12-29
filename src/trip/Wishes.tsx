import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useConvexAction, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { reason, upload, useRecorder } from "../lib";
import { useSession } from "../session";
import type { TripData } from "../Trip";
import { Icon, Sheet } from "../ui";

const common = ["gardens", "street food", "history", "temples", "museums", "nature", "shopping", "art"];

export default function Wishes({ open, onClose, data, tripId }: { open: boolean; onClose: () => void; data: TripData; tripId: Id<"trips"> }) {
  return (
    <Sheet open={open} onClose={onClose} title="Your wishes">
      <Form data={data} tripId={tripId} onDone={onClose} />
    </Sheet>
  );
}

function Form({ data, tripId, onDone }: { data: TripData; tripId: Id<"trips">; onDone: () => void }) {
  const session = useSession();
  const [interests, setInterests] = useState<string[]>(data.mine?.interests ?? []);
  const [pace, setPace] = useState<"easy" | "full">(data.mine?.pace ?? "easy");
  const [food, setFood] = useState(data.mine?.foodNeeds ?? "");
  const [limit, setLimit] = useState(data.mine?.dailyLimit?.toString() ?? "");
  const [own, setOwn] = useState("");

  const save = useMutation({ mutationFn: useConvexMutation(api.planning.savePreferences), onSuccess: onDone });
  const getUrl = useConvexMutation(api.voice.uploadUrl);
  const understand = useConvexAction(api.voice.preferences);
  const speak = useMutation({
    mutationFn: async (audio: Blob) => {
      const storageId = await upload(await getUrl(session.auth), audio);
      return await understand({ ...session.auth, storageId: storageId as Id<"_storage"> });
    },
    onSuccess: (heard) => {
      setInterests((now) => [...new Set([...now, ...heard.interests.map((i) => i.toLowerCase())])].slice(0, 8));
      setPace(heard.pace);
      if (heard.foodNeeds) setFood(heard.foodNeeds);
    },
  });
  const mic = useRecorder((audio) => speak.mutate(audio));
  const toggle = (i: string) => setInterests((now) => (now.includes(i) ? now.filter((x) => x !== i) : [...now, i].slice(0, 8)));
  const symbol = data.city.currency && new Intl.NumberFormat(undefined, { style: "currency", currency: data.city.currency }).formatToParts(0).find((p) => p.type === "currency")?.value;

  return (
    <form
      className="stack"
      style={{ gap: 24 }}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ ...session.auth, tripId, interests, pace, foodNeeds: food, dailyLimit: limit ? Number(limit) : undefined });
      }}
    >
      <div style={{ textAlign: "center" }}>
        <button type="button" className={`talk ${mic.recording ? "live" : ""}`} onClick={mic.toggle} disabled={speak.isPending} aria-label={mic.recording ? "Stop recording" : "Start recording"}><Icon name="mic" /></button>
        <p aria-live="polite">{mic.recording ? "Listening. Tap when you are done." : speak.isPending ? "Working out what you said" : "Tap and describe your ideal day"}</p>
      </div>
      {speak.data && (
        <div className="quote"><p className="small mid">We heard</p><blockquote>“{speak.data.heard}”</blockquote><p className="small">Check the choices below, then save.</p></div>
      )}
      {(mic.error || speak.isError) && <p className="error" role="alert">{mic.error || reason(speak.error)}</p>}

      <div className="label" role="group" aria-label="What you love">
        What do you love?
        <div className="row wrap" style={{ gap: 8 }}>
          {[...new Set([...common, ...interests])].map((i) => (
            <button type="button" key={i} className="pill" style={{ background: interests.includes(i) ? undefined : "var(--card-2)" }} aria-pressed={interests.includes(i)} onClick={() => toggle(i)}>{i}</button>
          ))}
        </div>
        <span className="field flat">
          <input aria-label="Something else you love" placeholder="Something else" value={own} maxLength={40} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (own.trim()) toggle(own.trim().toLowerCase()); setOwn(""); } }} />
          <button type="button" className="btn small" disabled={!own.trim()} onClick={() => { toggle(own.trim().toLowerCase()); setOwn(""); }}>Add</button>
        </span>
      </div>

      <div className="label" role="group" aria-label="Pace">
        How busy?
        <div className="segments" style={{ background: "var(--card-2)", boxShadow: "none" }}>
          {(["easy", "full"] as const).map((p) => <button type="button" key={p} aria-current={pace === p ? "page" : undefined} aria-pressed={pace === p} onClick={() => setPace(p)}>{p === "easy" ? "3 stops a day" : "5 stops a day"}</button>)}
        </div>
      </div>

      <label className="label">Food needs<span className="field flat"><input value={food} maxLength={120} placeholder="Vegetarian, no nuts" onChange={(e) => setFood(e.target.value)} /></span></label>

      <label className="label">
        <span className="row" style={{ gap: 6 }}><Icon name="lock" /> Daily budget, only you see it</span>
        <span className="field flat">
          {symbol && <span className="mid">{symbol}</span>}
          <input type="number" min="1" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Optional" />
        </span>
        <span className="small quiet" style={{ fontWeight: 400 }}>Nobody sees your number. Plan prices can hint at the lowest one, especially with two people.</span>
      </label>
      {save.isError && <p className="error" role="alert">{reason(save.error)}</p>}
      <button className="btn full" disabled={save.isPending}>Save my wishes</button>
    </form>
  );
}
