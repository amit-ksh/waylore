import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexAction, useConvexMutation } from "@convex-dev/react-query";
import { motion } from "motion/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { reason, upload, useRecorder } from "./lib";
import { useSession } from "./session";
import { Icon } from "./ui";

export default function Guide({ cityKey, enabled, about }: { cityKey?: string; enabled: boolean; about?: string }) {
  const session = useSession();
  const [id, setId] = useState<Id<"answers">>();
  const [text, setText] = useState("");
  useEffect(() => {
    setId(undefined);
    setText(about ? `What should I know about ${about}?` : "");
  }, [cityKey, about]);

  const ask = useMutation({ mutationFn: useConvexMutation(api.guide.ask), onSuccess: setId });
  const report = useMutation({ mutationFn: useConvexMutation(api.guide.report) });
  const { data } = useQuery(convexQuery(api.guide.get, id ? { id } : "skip"));

  const getUrl = useConvexMutation(api.voice.uploadUrl);
  const hear = useConvexAction(api.voice.question);
  const speak = useMutation({
    mutationFn: async (audio: Blob) => {
      const storageId = await upload(await getUrl(session.auth), audio);
      return await hear({ ...session.auth, storageId: storageId as Id<"_storage"> });
    },
    onSuccess: (heard) => {
      setText(heard);
      if (cityKey && heard) ask.mutate({ cityKey, question: heard });
    },
  });
  const mic = useRecorder((audio) => speak.mutate(audio));
  const busy = ask.isPending || speak.isPending || data?.status === "pending";

  return (
    <aside className="glass guide" id="guide">
      <h2>Ask the guide</h2>
      {!enabled && <p className="muted">Available for cities with web research.</p>}
      <form
        className="askbar"
        onSubmit={(e) => {
          e.preventDefault();
          if (cityKey && text.trim()) ask.mutate({ cityKey, question: text.trim() });
        }}
      >
        <input aria-label="Question" placeholder="When was it built?" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} disabled={!enabled} />
        {session.ready && (
          <button type="button" className={`round ${mic.recording ? "live" : ""}`} onClick={mic.toggle} disabled={!enabled || busy} aria-label={mic.recording ? "Stop recording" : "Ask by voice"}>
            <Icon name="mic" />
          </button>
        )}
        <button className="btn" disabled={!enabled || busy || !text.trim()}>{busy ? "Searching…" : "Ask"}</button>
      </form>
      {mic.recording && <p className="muted small" aria-live="polite">Listening… tap the mic to stop.</p>}
      {mic.error && <p className="error">{mic.error}</p>}
      {(ask.isError || speak.isError) && <p className="error">{reason(ask.error ?? speak.error)}</p>}
      {data?.status === "answered" && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} aria-live="polite">
          <p>{data.answer}</p>
          <blockquote>“{data.quote}”</blockquote>
          <a className="small" href={data.url} target="_blank" rel="noreferrer">
            <Icon name="link" /> {data.url && new URL(data.url).hostname} · searched {new Date(data.searchedAt).toLocaleDateString()}
          </a>
          <button className="plain report" onClick={() => id && report.mutate({ id })}>Report wrong</button>
        </motion.div>
      )}
      {data?.status === "unknown" && <p aria-live="polite">I don't know. I couldn't find a page that says this.</p>}
      {data?.status === "error" && <p className="error">The search failed. Ask again.</p>}
    </aside>
  );
}
