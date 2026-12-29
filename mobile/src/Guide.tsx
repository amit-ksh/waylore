import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Keyboard, Pressable, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexAction, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { reason } from "../../shared/play";
import CitySearch from "./CitySearch";
import { upload, useRecorder } from "./media";
import { useOnline } from "./offline";
import { Quote } from "./Place";
import { useSession } from "./session";
import { hush, say, useSpeaking } from "./speech";
import { c } from "./theme";
import { Err, Field, Icon, Link, Round, Says, Sheet, T } from "./ui";

type Subject = { cityKey: string; cityName: string; enabled: boolean; names: string[] };
type Asked = { id: Id<"answers">; question: string; cityKey: string };
const Context = createContext<{ open: (question?: string) => void; about: (s: Subject | null) => void }>({ open: () => {}, about: () => {} });
export const useGuide = () => useContext(Context);

/** Tells Pip which city the current screen is about. */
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
  const online = useOnline();
  const show = useCallback((question = "") => {
    setFirst(question);
    setOpen(true);
  }, []);
  const value = useMemo(() => ({ open: show, about: setSubject }), [show]);
  const close = () => {
    hush();
    setOpen(false);
  };
  const talk = useTalk(subject, first, open, (a) => setAsked((all) => [...all.filter((x) => x.id !== a.id), a]));
  const mine = asked.filter((a) => a.cityKey === subject?.cityKey);
  const ready = online && subject?.enabled;
  return (
    <Context.Provider value={value}>
      {children}
      <Sheet open={open} onClose={close} title={subject ? `Ask Pip about ${subject.cityName}` : "Ask Pip"} follow={mine.length > 1 || talk.ask.isPending ? `${mine.length}${talk.ask.isPending}` : undefined} footer={ready ? <AskBar talk={talk} mic={mine.length > 0} /> : undefined}>
        {!online ? <Says pose="sleep" text="I need a connection to look things up. Ask me again when you have a signal." />
          : !subject ? <><Says pose="wave" text="Which city are you curious about? Take me there first." /><CitySearch onDone={close} /></>
          : !subject.enabled ? <Says pose="oops" text={`I look answers up on the web, and I do that for two cities for now. ${subject.cityName} is not one of them.`} />
          : <Conversation subject={subject} asked={mine} talk={talk} />}
      </Sheet>
    </Context.Provider>
  );
}

function useTalk(subject: Subject | null, first: string, open: boolean, onAsked: (a: Asked) => void) {
  const session = useSession();
  const [text, setText] = useState("");
  const aloud = useRef(false);
  const askGuide = useConvexMutation(api.guide.ask);
  const ask = useMutation({
    mutationFn: (args: { cityKey: string; question: string }) => askGuide(args),
    onSuccess: (id, { question, cityKey }) => {
      onAsked({ id, question, cityKey });
      setText("");
    },
  });
  const send = (question: string) => {
    Keyboard.dismiss();
    if (question.trim() && subject) ask.mutate({ cityKey: subject.cityKey, question: question.trim() });
  };
  useEffect(() => {
    if (open && first) send(first);
  }, [open, first]);
  const getUrl = useConvexMutation(api.voice.uploadUrl);
  const hear = useConvexAction(api.voice.question);
  const speak = useMutation({
    mutationFn: async (uri: string) => await hear({ ...session.auth, storageId: (await upload(await getUrl(session.auth), uri, "audio/mp4")) as Id<"_storage"> }),
    onSuccess: (heard) => {
      if (!heard) return;
      // Asked aloud, so answered aloud.
      aloud.current = true;
      send(heard);
    },
  });
  const mic = useRecorder((uri) => speak.mutate(uri));
  const problem = mic.error || (ask.isError ? reason(ask.error) : speak.isError ? reason(speak.error) : "");
  return { text, setText, ask, send, speak, mic, aloud, problem, canSpeak: session.ready };
}
type Talk = ReturnType<typeof useTalk>;

const AskBar = ({ talk, mic }: { talk: Talk; mic: boolean }) => (
  <Field label="Question" placeholder="Type a question" maxLength={200} value={talk.text} onChangeText={talk.setText} returnKeyType="send" onSubmitEditing={() => talk.send(talk.text)}
    right={<View style={{ flexDirection: "row", gap: 4 }}>{talk.canSpeak && mic && !talk.text && <Round icon="mic" label={talk.mic.recording ? "Stop recording" : "Ask by voice"} color={talk.mic.recording ? "#fff" : c.ink} style={{ backgroundColor: talk.mic.recording ? c.event : "#fff" }} onPress={talk.mic.toggle} disabled={talk.speak.isPending} />}<Round icon="send" label="Ask" style={{ backgroundColor: c.lime }} disabled={!talk.text.trim() || talk.ask.isPending} onPress={() => talk.send(talk.text)} /></View>} />
);
export const TalkButton = ({ live, busy, label, onPress }: { live: boolean; busy: boolean; label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} style={{ alignSelf: "center" }}>
    {({ pressed }) => <View style={{ width: 104, borderRadius: 52, backgroundColor: live ? "#b82456" : c.limeEdge, paddingBottom: pressed ? 0 : 6, marginTop: pressed ? 6 : 0, opacity: busy ? 0.6 : 1 }}><View style={{ height: 104, borderRadius: 52, alignItems: "center", justifyContent: "center", backgroundColor: live ? c.event : c.lime }}><Icon name="mic" size={40} color={live ? "#fff" : c.ink} /></View></View>}
  </Pressable>
);

function Conversation({ subject, asked, talk }: { subject: Subject; asked: Asked[]; talk: Talk }) {
  const [x, y, z] = subject.names;
  const ideas = [x && `What is ${x} known for?`, y && `When was ${y} built?`, z && `What does it cost to visit ${z}?`].filter(Boolean) as string[];
  return (
    <>
      {asked.length === 0 && !talk.ask.isPending && (
        <>
          <Says pose="wave" text={`Ask me anything about ${subject.cityName}. I always show the sentence I found, and if I can't find one, I'll say so.`} />
          {talk.canSpeak && <View style={{ gap: 10 }}><TalkButton live={talk.mic.recording} busy={talk.speak.isPending} label={talk.mic.recording ? "Stop recording" : "Ask by voice"} onPress={talk.mic.toggle} /><T w={600} style={{ textAlign: "center" }} accessibilityLiveRegion="polite">{talk.mic.recording ? "Listening. Tap when you are done." : talk.speak.isPending ? "Writing down what you said" : "Tap and ask out loud"}</T></View>}
          <View style={{ gap: 8 }}>{ideas.map((q) => <Pressable key={q} accessibilityRole="button" onPress={() => talk.send(q)} style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 22, backgroundColor: c.well }}><T w={600} size={15}>{q}</T></Pressable>)}</View>
        </>
      )}
      {asked.map((a, i) => <Answer key={a.id} {...a} aloud={i === asked.length - 1 ? talk.aloud : undefined} />)}
      {talk.ask.isPending && <Bubble text={talk.ask.variables?.question ?? ""} />}
      {asked.length > 0 && (talk.mic.recording || talk.speak.isPending) && <T w={600} style={{ textAlign: "center" }}>{talk.mic.recording ? "Listening. Tap when you are done." : "Writing down what you said"}</T>}
      <Err text={talk.problem} />
    </>
  );
}
const Bubble = ({ text }: { text: string }) => <View style={{ alignSelf: "flex-end", maxWidth: "85%", paddingVertical: 12, paddingHorizontal: 16, borderRadius: 22, borderBottomRightRadius: 6, backgroundColor: c.ink }}><T color="#fff">{text}</T></View>;

function Answer({ id, question, aloud }: Asked & { aloud?: RefObject<boolean> }) {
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
      <Bubble text={question} />
      <View accessibilityLiveRegion="polite" style={{ gap: 14 }}>
        {!data || data.status === "pending" ? <Says pose="search" busy text="Reading up on it. This can take 20 seconds." />
          : data.status === "answered" ? (
            <>
              <Says text={data.answer === data.quote ? "Here is what the page says:" : data.answer} />
              <Quote quote={data.quote!} url={data.url!}>
                <Link icon={speaking ? "mute" : "sound"} label={speaking ? "Stop" : "Listen"} onPress={() => (speaking ? hush() : say(words, id))} />
                <Link label="Report wrong" onPress={() => report.mutate({ id })} />
              </Quote>
            </>
          ) : <Says pose="oops" text={data.status === "unknown" ? words : "The search failed. Ask me again in a moment."} />}
      </View>
    </>
  );
}
