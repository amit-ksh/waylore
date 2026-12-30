import { useState, type ReactNode } from "react";
import { Pressable, Share, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { datesText, reason } from "../../shared/play";
import { DatesSheet } from "./Calendar";
import Go from "./Go";
import { useGuideSubject } from "./Guide";
import { Hud, Level, MapButtons } from "./Hud";
import { isSaved, useKept, useOnline } from "./offline";
import { Card, Panel, type Snap } from "./Panel";
import { go, useBack } from "./router";
import { useSession } from "./session";
import { s, shadow } from "./theme";
import Plan from "./trip/Plan";
import Quest from "./trip/Quest";
import Story from "./trip/Story";
import { SignInCard } from "./Trips";
import { Btn, Faces, H1, Icon, Logo, Quiet, Round, Says, Segments, Sheet, T, Waiting, useToast } from "./ui";
import { useScene } from "./world/scene";

export type TripData = NonNullable<FunctionReturnType<typeof api.trips.get>>;
export type TabProps = { data: TripData; tripId: Id<"trips">; frame: (body: ReactNode, more?: { peek?: number; key?: string }) => ReactNode; setSnap: (s: Snap) => void; invite: () => void; pickDates: () => void };
const open = { plan: "half", quest: "peek", story: "full" } as const;
const tabs = { plan: Plan, quest: Quest, story: Story };
type Tab = keyof typeof tabs;
// Invites open on the website when it is live, and straight in the app until then.
const SITE = process.env.EXPO_PUBLIC_APP_URL;

export default function Trip({ tripId, tab, going }: { tripId: string; tab: string; going: string }) {
  const session = useSession();
  const { data: live, isPending } = useQuery(convexQuery(api.trips.get, session.ready ? { ...session.auth, tripId } : "skip"));
  const online = useOnline();
  const kept = useKept(`trip:${tripId}`, live ?? undefined, isSaved(live?.trip.cityKey));
  // What is saved shows until the server answers. If it says no, that is the answer.
  const data = live === null && online ? undefined : (live ?? kept);
  if (session.ready && data) return <Open data={data} tripId={tripId as Id<"trips">} tab={tab} going={going} />;
  return <Shut wait={!session.ready ? "sign" : isPending ? "load" : ""} />;
}
function Shut({ wait }: { wait: string }) {
  useScene({ place: null, pins: [] }, []);
  return (
    <>
      <Hud><Logo /></Hud>
      <Card label="Trip">{wait === "sign" ? <SignInCard text="Sign in to open this trip." /> : wait === "load" ? <Waiting height={150} /> : <><H1>Trip not found</H1><Says pose="oops" text="It was deleted, or you're not on it. If someone invited you, open their link again." /><Btn tone="soft" label="Your quest log" onPress={() => go("/trips", true)} /></>}</Card>
    </>
  );
}

function Open({ data, tripId, tab, going }: { data: TripData; tripId: Id<"trips">; tab: string; going: string }) {
  const [menu, setMenu] = useState(false);
  const [dates, setDates] = useState(false);
  const { trip, city } = data;
  const current: Tab = tab in tabs ? (tab as Tab) : trip.status === "active" ? "quest" : "plan";
  const [snap, setSnap] = useState<Snap>(open[current]);
  useGuideSubject(trip.cityKey, city.name, city.researched, data.quests.filter((q) => q.stop.kind === "sight").map((q) => q.stop.name));
  useBack(!going && snap !== "peek" ? () => setSnap("peek") : null);
  const target = data.quests.find((q) => q._id === going);
  if (target) return <Go key={going} data={data} tripId={tripId} quest={target} onEnd={() => { setSnap("peek"); go(`/trip/${tripId}?tab=quest`, true); }} />;

  const link = SITE ? `${SITE}/join/${trip.inviteCode}` : `app.waylore://app/join/${trip.inviteCode}`;
  const invite = () => void Share.share({ message: `Join our ${trip.name} on Waylore: ${link}` });
  const Body = tabs[current];
  const frame: TabProps["frame"] = (body, more = {}) => (
    <Panel
      label={trip.name}
      snap={snap}
      onSnap={setSnap}
      peek={more.peek ?? 146}
      scrollKey={`${current}${more.key ?? ""}`}
      head={
        <View style={{ gap: 12 }}>
          <View style={s.row}>
            <View style={s.grow}><H1 size={23} numberOfLines={1}>{trip.name}</H1><Quiet>{trip.roam ? "Free roam" : datesText(trip.startDate, trip.endDate)}</Quiet></View>
            {data.members.length > 1 && <Faces names={data.members.map((m) => m.name)} />}
            <Round icon="share" label="Invite" onPress={invite} />
            <Round icon="more" label="Trip options" onPress={() => setMenu(true)} />
          </View>
          <Segments options={[["plan", "Plan"], ["quest", "Quest"], ["story", "Story"]] as const} value={current} onPick={(k) => { setSnap(open[k]); go(`/trip/${tripId}?tab=${k}`, true); }} />
        </View>
      }
    >{body}</Panel>
  );
  return (
    <>
      <MapButtons />
      <Hud>
        <View style={[s.row, s.apart]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Explore ${city.name}`} onPress={() => go(`/city/${encodeURIComponent(trip.cityKey)}`)} style={[s.row, shadow, { height: 52, gap: 8, paddingLeft: 14, paddingRight: 18, borderRadius: 26, backgroundColor: "#fff", flexShrink: 1 }]}><Icon name="compass" /><T w={700} numberOfLines={1} style={{ flexShrink: 1 }}>Explore {city.name}</T></Pressable>
          <Level />
        </View>
      </Hud>
      <Body key={current} data={data} tripId={tripId} frame={frame} setSnap={setSnap} invite={invite} pickDates={() => setDates(true)} />
      <Options open={menu} onClose={() => setMenu(false)} data={data} tripId={tripId} onDates={() => setDates(true)} />
      <Dates open={dates} onClose={() => setDates(false)} data={data} tripId={tripId} />
    </>
  );
}

function Dates({ open, onClose, data, tripId }: { open: boolean; onClose: () => void; data: TripData; tripId: Id<"trips"> }) {
  const session = useSession();
  const toast = useToast();
  const { trip } = data;
  const save = useMutation({ mutationFn: useConvexMutation(api.trips.setDates), onSuccess: () => { toast({ text: "Dates saved" }); if (trip.roam) go(`/trip/${tripId}?tab=plan`, true); }, onError: (e) => toast({ text: reason(e) }) });
  return <DatesSheet city={{ key: trip.cityKey, name: data.city.name }} key={trip.startDate + trip.endDate} open={open} onClose={onClose} start={trip.roam ? "" : trip.startDate} end={trip.roam ? "" : trip.endDate} action="Save" onPick={(startDate, endDate) => { save.mutate({ ...session.auth, tripId, startDate, endDate }); onClose(); }} />;
}
function Options({ open, onClose, data, tripId, onDates }: { open: boolean; onClose: () => void; data: TripData; tripId: Id<"trips">; onDates: () => void }) {
  const session = useSession();
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const organiser = data.me.role === "organiser";
  const failed = (e: unknown) => toast({ text: reason(e) });
  const reset = useMutation({ mutationFn: useConvexMutation(api.trips.resetInvite), onSuccess: () => toast({ text: "The old invite link has stopped working" }), onError: failed });
  const leave = useMutation({ mutationFn: useConvexMutation(api.trips.leave), onSuccess: () => go("/trips", true), onError: failed });
  const close = () => {
    setSure(false);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={sure ? (organiser ? "Delete this trip?" : "Leave this trip?") : "Trip options"}>
      {sure ? (
        <>
          <Says pose="oops" text={organiser ? "It goes for everyone, with every check-in, photo and XP earned on it. This cannot be undone." : "Your check-ins, photos, wishes and XP from it go with you. You would need a new invite to come back."} />
          <Btn tone="danger" label={organiser ? "Delete the trip" : "Leave the trip"} disabled={leave.isPending} onPress={() => leave.mutate({ ...session.auth, tripId })} />
          <Btn tone="soft" label="Keep it" onPress={() => setSure(false)} />
        </>
      ) : (
        <>
          {organiser && <Btn tone="soft" icon="trips" label={data.trip.roam ? "Pick dates" : "Change dates"} onPress={() => { close(); setTimeout(onDates, 350); }} />}
          {organiser && <Btn tone="soft" icon="link" label="Replace the invite link" onPress={() => { reset.mutate({ ...session.auth, tripId }); close(); }} />}
          <Btn tone="danger" label={organiser ? "Delete the trip" : "Leave the trip"} onPress={() => setSure(true)} />
        </>
      )}
    </Sheet>
  );
}
