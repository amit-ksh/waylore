import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import type { FunctionReturnType } from "convex/server";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { DatesSheet } from "./Calendar";
import Go from "./Go";
import { useGuideSubject } from "./Guide";
import { Hud, Level, MapButtons } from "./Hud";
import { datesText, go, reason, share } from "./lib";
import { Panel, type Snap } from "./Panel";
import { isSaved, useKept, useOnline } from "./offline";
import { useSession } from "./session";
import Plan from "./trip/Plan";
import Quest from "./trip/Quest";
import Story from "./trip/Story";
import { SignInCard } from "./Trips";
import { Faces, Icon, Logo, Round, Says, Sheet, useToast } from "./ui";
import { useScene } from "./world/scene";

export type TripData = NonNullable<FunctionReturnType<typeof api.trips.get>>;
export type TabProps = { data: TripData; tripId: Id<"trips">; frame: (body: React.ReactNode, more?: { peek?: number; key?: string }) => React.ReactNode; setSnap: (s: Snap) => void; invite: () => void; pickDates: () => void };
/** How far the panel opens for each part: the quest is about the map, the story about the pictures. */
const open = { plan: "half", quest: "peek", story: "full" } as const;
const tabs = { plan: ["Plan", Plan], quest: ["Quest", Quest], story: ["Story", Story] } as const;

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
      <Panel label="Trip" fit>
        {wait === "sign" ? (
          <SignInCard text="Sign in to open this trip." />
        ) : wait === "load" ? (
          <div className="waiting" style={{ height: 160 }} />
        ) : (
          <div className="stack">
            <h1>Trip not found</h1>
            <Says pose="oops">It was deleted, or you're not on it. If someone invited you, open their link again.</Says>
            <button className="btn soft" onClick={() => go("/trips")}>Your quest log</button>
          </div>
        )}
      </Panel>
    </>
  );
}

function Open({ data, tripId, tab, going }: { data: TripData; tripId: Id<"trips">; tab: string; going: string }) {
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const [dates, setDates] = useState(false);
  const { trip, city } = data;
  const current = tab in tabs ? (tab as keyof typeof tabs) : trip.status === "active" ? "quest" : "plan";
  const [snap, setSnap] = useState<Snap>(open[current]);
  useGuideSubject(trip.cityKey, city.name, city.researched, data.quests.filter((q) => q.stop.kind === "sight").map((q) => q.stop.name));

  const target = data.quests.find((q) => q._id === going);
  if (target) return <Go key={going} data={data} tripId={tripId} quest={target} onEnd={() => go(`/trip/${tripId}?tab=quest`, true)} />;

  const link = `${location.origin}/join/${trip.inviteCode}`;
  const invite = async () => {
    const what = await share({ title: trip.name, text: `Join our ${trip.name}`, url: link }, link);
    if (what === "copied") toast({ text: "Invite link copied" });
  };
  const Tab = tabs[current][1];
  const frame: TabProps["frame"] = (body, more = {}) => (
    <Panel
      label={trip.name}
      snap={snap}
      onSnap={setSnap}
      peek={more.peek ?? 152}
      scrollKey={`${current}${more.key ?? ""}`}
      head={
        <div className="stack" style={{ gap: 12 }}>
          <div className="row">
            <div className="grow">
              <h1 className="clip" style={{ fontSize: 23 }}>{trip.name}</h1>
              <p className="small quiet">{trip.roam ? "Free roam" : datesText(trip.startDate, trip.endDate)}</p>
            </div>
            {data.members.length > 1 && <Faces names={data.members.map((m) => m.name)} />}
            <Round icon="share" label="Invite" tone="soft" onClick={invite} />
            <Round icon="more" label="Trip options" tone="soft" onClick={() => setMenu(true)} />
          </div>
          <nav className="segments" aria-label="Trip">
            {Object.entries(tabs).map(([key, [label]]) => (
              <button key={key} aria-current={key === current ? "page" : undefined} onClick={() => { go(`/trip/${tripId}?tab=${key}`, true); setSnap(open[key as keyof typeof tabs]); }}>{label}</button>
            ))}
          </nav>
        </div>
      }
    >
      {body}
    </Panel>
  );

  return (
    <>
      <Hud>
        <div className="row apart">
          <button className="citybar" style={{ flex: "none", padding: "4px 18px 4px 14px", fontWeight: 700, gap: 8 }} onClick={() => go(`/explore?city=${encodeURIComponent(trip.cityKey)}`)}><Icon name="compass" /> Explore {city.name}</button>
          <Level />
        </div>
      </Hud>
      <MapButtons />
      <Tab key={current} data={data} tripId={tripId} frame={frame} setSnap={setSnap} invite={invite} pickDates={() => setDates(true)} />
      <Options open={menu} onClose={() => setMenu(false)} data={data} tripId={tripId} onDates={() => setDates(true)} />
      <Dates open={dates} onClose={() => setDates(false)} data={data} tripId={tripId} />
    </>
  );
}

function Dates({ open, onClose, data, tripId }: { open: boolean; onClose: () => void; data: TripData; tripId: Id<"trips"> }) {
  const session = useSession();
  const toast = useToast();
  const save = useMutation({ mutationFn: useConvexMutation(api.trips.setDates), onSuccess: () => toast({ text: "Dates saved" }), onError: (e) => toast({ text: reason(e) }) });
  const { trip } = data;
  return (
    <DatesSheet
      city={{ key: trip.cityKey, name: data.city.name }}
      key={trip.startDate + trip.endDate}
      open={open}
      onClose={onClose}
      start={trip.roam ? "" : trip.startDate}
      end={trip.roam ? "" : trip.endDate}
      action="Save"
      onPick={(startDate, endDate) => {
        save.mutate({ ...session.auth, tripId, startDate, endDate });
        onClose();
      }}
    />
  );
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
          <Says pose="oops">{organiser ? "It goes for everyone, with every check-in, photo and XP earned on it. This cannot be undone." : "Your check-ins, photos, wishes and XP from it go with you. You would need a new invite to come back."}</Says>
          <button className="btn danger full" disabled={leave.isPending} onClick={() => leave.mutate({ ...session.auth, tripId })}>{organiser ? "Delete the trip" : "Leave the trip"}</button>
          <button className="btn soft full" onClick={() => setSure(false)}>Keep it</button>
        </>
      ) : (
        <>
          {organiser && <button className="btn soft full" onClick={() => { close(); onDates(); }}><Icon name="trips" /> {data.trip.roam ? "Pick dates" : "Change dates"}</button>}
          {organiser && <button className="btn soft full" onClick={() => { reset.mutate({ ...session.auth, tripId }); close(); }}><Icon name="link" /> Replace the invite link</button>}
          <button className="btn danger full" onClick={() => setSure(true)}>{organiser ? "Delete the trip" : "Leave the trip"}</button>
        </>
      )}
    </Sheet>
  );
}
