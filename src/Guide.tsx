import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexAction, useConvexMutation } from "@convex-dev/react-query";
import { motion } from "motion/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import CitySearch from "./CitySearch";
import { reason, siteOf, upload, useRecorder } from "./lib";
import { useSession } from "./session";
import { canSpeak, hush, say, useSpeaking } from "./speech";
import { Icon, Says, Sheet } from "./ui";

type Subject = { cityKey: string; cityName: string; enabled: boolean; names: string[] };
type Asked = { id: Id<"answers">; question: string; cityKey: string };
const Context = createContext<{ open: (question?: string) => void; about: (s: Subject | null) => void }>({ open: () => {}, about: () => {} });
export const useGuide = () => useContext(Context);

/** Tells the guide which city the current screen is about. */
export function useGuideSubject(cityKey: string | undefined, cityName: string, enabled: boolean, names: string[]) {
  const { about } = useGuide();
  const list = names.slice(0, 3).join("|");
  useEffect(() => {
    if (cityKey) about({ cityKey, cityName, enabled, names: list ? list.split("|") : [] });
  }, [about, cityKey, cityName, enabled, list]);
  useEffect(() => () => about(null), [about]);
}

export function GuideProvider({ children }: { children: ReactNode }) {
  const [subject, setSubject] = useState<Subject | null>(null);
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState("");
  const [asked, setAsked] = useState<Asked[]>([]);
  const show = useCallback((question = "") => {
    setFirst(question);
    setOpen(true);
  }, []);
  const value = useMemo(() => ({ open: show, about: setSubject }), [show]);
  return (
    <Context.Provider value={value}>
      {children}
      <Sheet open={open} onClose={() => setOpen(false)} title={subject ? `Ask Pip about ${subject.cityName}` : "Ask Pip"}>
        {!subject ? (
          <>
            <Says pose="wave">Which city are you curious about? Take me there first.</Says>
            <CitySearch onDone={() => setOpen(false)} />
          </>
        ) : !subject.enabled ? (
          <Says pose="oops">I look answers up on the web, and I do that for two cities for now. {subject.cityName} is not one of them.</Says>
        ) : (
          <Conversation subject={subject} first={first} asked={asked.filter((a) => a.cityKey === subject.cityKey)} onAsked={(a) => setAsked((all) => [...all.filter((x) => x.id !== a.id), a])} />
        )}
      </Sheet>
    </Context.Provider>
  );
}

function Conversation({ subject, first, asked, onAsked }: { subject: Subject; first: string; asked: Asked[]; onAsked: (a: Asked) => void }) {
  const session = useSession();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const askGuide = useConvexMutation(api.guide.ask);
  const ask = useMutation({
    mutationFn: (args: { cityKey: string; question: string }) => askGuide(args),
    onSuccess: (id, { question }) => {
      onAsked({ id, question, cityKey: subject.cityKey });
      setText("");
    },
  });
  const send = (question: string) => question.trim() && ask.mutate({ cityKey: subject.cityKey, question: question.trim() });

  const aloud = useRef(false);
  useEffect(() => hush, []);
  const begun = useRef(false);
  useEffect(() => {
    if (first && !begun.current) send(first);
    begun.current = true;
  }, [first]);
  // Braces matter: newer browsers return a promise from scrollIntoView, which React would take for a clean-up function.
  useEffect(() => {
    void end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [asked.length]);

  const getUrl = useConvexMutation(api.voice.uploadUrl);
  const hear = useConvexAction(api.voice.question);
  const speak = useMutation({
    mutationFn: async (audio: Blob) => {
      const storageId = await upload(await getUrl(session.auth), audio);
      return await hear({ ...session.auth, storageId: storageId as Id<"_storage"> });
    },
    onSuccess: (heard) => {
      if (!heard) return;
      // Asked aloud, so answered aloud.
      aloud.current = true;
      send(heard);
    },
  });
  const mic = useRecorder((audio) => speak.mutate(audio));
  const [a, b, c] = subject.names;
  const ideas = [a && `What is ${a} known for?`, b && `When was ${b} built?`, c && `What does it cost to visit ${c}?`].filter(Boolean) as string[];
  const problem = mic.error || (ask.isError ? reason(ask.error) : speak.isError ? reason(speak.error) : "");

  return (
    <>
      {asked.length === 0 && !ask.isPending && (
        <>
          <Says pose="wave">Ask me anything about {subject.cityName}. I always show the sentence I found, and if I can't find one, I'll say so.</Says>
          {session.ready && (
            <div style={{ textAlign: "center" }}>
              <button type="button" className={`talk ${mic.recording ? "live" : ""}`} onClick={mic.toggle} disabled={speak.isPending} aria-label={mic.recording ? "Stop recording" : "Ask by voice"}>
                <Icon name="mic" />
              </button>
              <p className="mid" aria-live="polite">{mic.recording ? "Listening. Tap when you are done." : speak.isPending ? "Writing down what you said" : "Tap and ask out loud"}</p>
            </div>
          )}
          <div className="row wrap">
            {ideas.map((q) => <button key={q} className="pill" style={{ whiteSpace: "normal", padding: "8px 16px" }} onClick={() => send(q)}>{q}</button>)}
          </div>
        </>
      )}
      {asked.map((q, i) => <Answer key={q.id} {...q} aloud={i === asked.length - 1 ? aloud : undefined} />)}
      {ask.isPending && <p className="asked">{ask.variables?.question}</p>}
      {problem && <p className="error" role="alert">{problem}</p>}
      <div ref={end} />
      <form
        className="askbar"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <span className="field">
          <input aria-label="Question" placeholder="Type a question" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" />
          {session.ready && asked.length > 0 && !text && (
            <button type="button" className={`round ${mic.recording ? "dark" : ""}`} onClick={mic.toggle} disabled={speak.isPending} aria-label={mic.recording ? "Stop recording" : "Ask by voice"}><Icon name="mic" /></button>
          )}
          <button className="round lime" aria-label="Ask" disabled={!text.trim() || ask.isPending}><Icon name="send" /></button>
        </span>
      </form>
    </>
  );
}

function Answer({ id, question, aloud }: Asked & { aloud?: React.RefObject<boolean> }) {
  const speaking = useSpeaking() === id;
  const { data } = useQuery(convexQuery(api.guide.get, { id }));
  const report = useMutation({ mutationFn: useConvexMutation(api.guide.report) });
  const words = data?.status === "answered" ? (data.answer === data.quote ? data.quote! : data.answer!) : data?.status === "unknown" ? "I don't know. I couldn't find a page that says this." : "";
  useEffect(() => {
    if (!words || !aloud?.current) return;
    aloud.current = false;
    say(words, id);
  }, [words]);
  return (
    <>
      <p className="asked">{question}</p>
      <div aria-live="polite" className="stack">
        {!data || data.status === "pending" ? (
          <Says pose="search" busy>Reading up on it. This can take 20 seconds.</Says>
        ) : data.status === "answered" ? (
          <motion.div className="stack" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <Says>{data.answer === data.quote ? "Here is what the page says:" : data.answer}</Says>
            <div className="quote">
              <blockquote>“{data.quote}”</blockquote>
              <div className="row apart wrap small">
                <a className="row" style={{ gap: 6 }} href={data.url} target="_blank" rel="noreferrer"><Icon name="link" /> {siteOf(data.url!)}</a>
                {canSpeak && <button className="link small row" style={{ gap: 5 }} onClick={() => (speaking ? hush() : say(words, id))}><Icon name={speaking ? "mute" : "sound"} /> {speaking ? "Stop" : "Listen"}</button>}
                <button className="link small" onClick={() => report.mutate({ id })}>Report wrong</button>
              </div>
            </div>
          </motion.div>
        ) : data.status === "unknown" ? (
          <Says pose="oops">I don't know. I couldn't find a page that says this.</Says>
        ) : (
          <Says pose="oops">The search failed. Ask me again in a moment.</Says>
        )}
      </div>
    </>
  );
}
