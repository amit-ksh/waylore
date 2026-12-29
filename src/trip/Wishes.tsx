import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useConvexAction, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { go, reason, upload, useRecorder } from "../lib";
import { useSession } from "../session";
import type { TabProps } from "../Trip";
import { Icon } from "../ui";

const ideas = ["gardens", "street food", "history", "temples", "museums", "nature", "shopping", "art"];

export default function Wishes({ data, tripId }: TabProps) {
  const session = useSession();
  const locked = data.trip.status !== "planning" || data.trip.building;
  const [interests, setInterests] = useState<string[]>(data.mine?.interests ?? []);
  const [pace, setPace] = useState<"easy" | "full">(data.mine?.pace ?? "easy");
  const [food, setFood] = useState(data.mine?.foodNeeds ?? "");
  const [limit, setLimit] = useState(data.mine?.dailyLimit?.toString() ?? "");
  const [own, setOwn] = useState("");

  const save = useMutation({ mutationFn: useConvexMutation(api.planning.savePreferences), onSuccess: () => go(`/trip/${tripId}?tab=plans`) });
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
  useEffect(() => speak.reset(), [locked]);

  const toggle = (i: string) => setInterests((now) => (now.includes(i) ? now.filter((x) => x !== i) : [...now, i].slice(0, 8)));

  if (locked)
    return (
      <div className="glass empty">
        <p>Wishes are locked while there are plans, so nobody can work out another person's budget.</p>
        {data.mine && <p className="muted">You asked for: {data.mine.interests.join(", ") || "no particular interests"}.</p>}
      </div>
    );

  return (
    <div className="columns">
      <section className="glass center">
        <h2>Say what you want</h2>
        <p className="muted">About 30 seconds: what you love, how busy a day, what you eat.</p>
        <button type="button" className={`talk ${mic.recording ? "live" : ""}`} onClick={mic.toggle} disabled={speak.isPending} aria-label={mic.recording ? "Stop recording" : "Start recording"}>
          <Icon name="mic" />
        </button>
        <p aria-live="polite">{mic.recording ? "Listening… tap to stop" : speak.isPending ? "Working out what you said…" : "Tap to talk"}</p>
        {speak.data && <blockquote>We heard: “{speak.data.heard}”<br /><span className="muted small">Check the choices before saving.</span></blockquote>}
        {mic.error && <p className="error">{mic.error}</p>}
        {speak.isError && <p className="error">{reason(speak.error)}</p>}
      </section>
      <form
        className="glass"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ ...session.auth, tripId, interests, pace, foodNeeds: food, dailyLimit: limit ? Number(limit) : undefined });
        }}
      >
        <h2>Your wishes</h2>
        <div className="row">
          {[...new Set([...ideas, ...interests])].map((i) => (
            <button type="button" key={i} className={`chip ${interests.includes(i) ? "on" : ""}`} aria-pressed={interests.includes(i)} onClick={() => toggle(i)}>{i}</button>
          ))}
        </div>
        <div className="askbar">
          <input aria-label="Another interest" placeholder="Something else" value={own} maxLength={40} onChange={(e) => setOwn(e.target.value)} />
          <button type="button" className="btn soft" onClick={() => { if (own.trim()) toggle(own.trim().toLowerCase()); setOwn(""); }}>Add</button>
        </div>
        <fieldset className="row">
          <legend>Pace</legend>
          {(["easy", "full"] as const).map((p) => (
            <button type="button" key={p} className={`chip ${pace === p ? "on" : ""}`} aria-pressed={pace === p} onClick={() => setPace(p)}>{p === "easy" ? "Easy, 3 stops a day" : "Full, 5 stops a day"}</button>
          ))}
        </fieldset>
        <label className="block">Food needs<input className="field" value={food} maxLength={120} placeholder="Vegetarian, no nuts…" onChange={(e) => setFood(e.target.value)} /></label>
        <label className="block"><span><Icon name="lock" /> Daily limit per person, local currency (only you see it)</span>
          <input className="field" type="number" min="1" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Optional" />
        </label>
        <p className="muted small">Nobody sees your number. Plan prices can hint at the lowest one, especially with two people.</p>
        <button className="btn" disabled={save.isPending}>Save my wishes</button>
        {save.isError && <p className="error">{reason(save.error)}</p>}
      </form>
    </div>
  );
}
