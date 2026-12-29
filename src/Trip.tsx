import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import type { FunctionReturnType } from "convex/server";
import { motion } from "motion/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { DatesSheet } from "./Calendar";
import { useGuideSubject } from "./Guide";
import { datesText, go, reason, share } from "./lib";
import { useSession } from "./session";
import Plan from "./trip/Plan";
import Quest from "./trip/Quest";
import Story from "./trip/Story";
import { SignInCard } from "./Trips";
import { Credit, Faces, Icon, Photo, Round, Sheet, useToast } from "./ui";

export type TripData = NonNullable<FunctionReturnType<typeof api.trips.get>>;
export type TabProps = { data: TripData; tripId: Id<"trips">; invite: () => void };
const tabs = { plan: ["Plan", Plan], quest: ["Quest", Quest], story: ["Story", Story] } as const;

export default function Trip({ tripId, tab }: { tripId: string; tab: string }) {
  const session = useSession();
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const { data, isPending } = useQuery(convexQuery(api.trips.get, session.ready ? { ...session.auth, tripId } : "skip"));
  useGuideSubject(data?.trip.cityKey, data?.city.name ?? "", data?.city.researched ?? false, data?.quests.filter((q) => q.stop.kind === "sight").map((q) => q.stop.name) ?? []);

  if (!session.ready) return <main className="page stack" style={{ paddingTop: 28 }}><h1>Your trip</h1><SignInCard text="Sign in to open this trip." /></main>;
  if (isPending) return <main className="page"><div className="waiting" style={{ height: 260, marginTop: 24 }} /></main>;
  if (!data)
    return (
      <main className="page stack" style={{ paddingTop: 28 }}>
        <h1>Trip not found</h1>
        <p className="quiet">It was deleted, or you are not on it. If someone invited you, open their link again.</p>
        <button className="btn soft" style={{ justifySelf: "start" }} onClick={() => go("/trips")}>Your trips</button>
      </main>
    );

  const current = tab in tabs ? (tab as keyof typeof tabs) : data.trip.status === "active" ? "quest" : "plan";
  const Panel = tabs[current][1];
  const link = `${location.origin}/join/${data.trip.inviteCode}`;
  const invite = async () => {
    const what = await share({ title: data.trip.name, text: `Join our ${data.trip.name}`, url: link }, link);
    if (what === "copied") toast({ text: "Invite link copied" });
  };

  return (
    <main className="page stack" style={{ gap: 22 }}>
      <section className="photo cover short on-photo">
        <Photo photo={data.city.photo} big eager />
        <div className="row apart">
          <Round icon="back" label="Your trips" tone="glass" onClick={() => go("/trips")} />
          <Round icon="more" label="Trip options" tone="glass" onClick={() => setMenu(true)} />
        </div>
        <div className="stack" style={{ gap: 12 }}>
          <div>
            <h1>{data.trip.name}</h1>
            <p style={{ marginTop: 6 }}>{datesText(data.trip.startDate, data.trip.endDate)}</p>
          </div>
          <div className="row">
            <Faces names={data.members.map((m) => m.name)} ground="rgb(255 255 255 / .85)" />
            <button className="btn small" style={{ background: "#fff", color: "#111512" }} onClick={invite}><Icon name="share" /> Invite</button>
          </div>
          <Credit photo={data.city.photo} />
        </div>
      </section>

      <nav className="segments" aria-label="Trip">
        {Object.entries(tabs).map(([key, [label]]) => (
          <button key={key} aria-current={key === current ? "page" : undefined} onClick={() => go(`/trip/${tripId}?tab=${key}`, true)}>{label}</button>
        ))}
      </nav>

      <motion.div key={current} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <Panel data={data} tripId={tripId as Id<"trips">} invite={invite} />
      </motion.div>
      <Options open={menu} onClose={() => setMenu(false)} data={data} tripId={tripId as Id<"trips">} />
    </main>
  );
}

function Options({ open, onClose, data, tripId }: { open: boolean; onClose: () => void; data: TripData; tripId: Id<"trips"> }) {
  const session = useSession();
  const toast = useToast();
  const [dates, setDates] = useState(false);
  const [sure, setSure] = useState(false);
  const organiser = data.me.role === "organiser";
  const failed = (e: unknown) => toast({ text: reason(e) });
  const setTripDates = useMutation({ mutationFn: useConvexMutation(api.trips.setDates), onSuccess: () => toast({ text: "Dates changed" }), onError: failed });
  const reset = useMutation({ mutationFn: useConvexMutation(api.trips.resetInvite), onSuccess: () => toast({ text: "The old invite link has stopped working" }), onError: failed });
  const leave = useMutation({ mutationFn: useConvexMutation(api.trips.leave), onSuccess: () => go("/trips", true), onError: failed });
  const close = () => {
    setSure(false);
    onClose();
  };
  return (
    <>
      <Sheet open={open} onClose={close} title={sure ? (organiser ? "Delete this trip?" : "Leave this trip?") : "Trip options"}>
        {sure ? (
          <>
            <p className="quiet">{organiser ? "It goes for everyone, with every check-in and photo. This cannot be undone." : "Your check-ins, photos and wishes go with you. You would need a new invite to come back."}</p>
            <button className="btn danger full" disabled={leave.isPending} onClick={() => leave.mutate({ ...session.auth, tripId })}>{organiser ? "Delete the trip" : "Leave the trip"}</button>
            <button className="btn soft full" onClick={() => setSure(false)}>Keep it</button>
          </>
        ) : (
          <>
            {organiser && <button className="btn soft full" onClick={() => { close(); setDates(true); }}><Icon name="trips" /> Change dates</button>}
            {organiser && <button className="btn soft full" onClick={() => { reset.mutate({ ...session.auth, tripId }); close(); }}><Icon name="link" /> Replace the invite link</button>}
            <button className="btn danger full" onClick={() => setSure(true)}>{organiser ? "Delete the trip" : "Leave the trip"}</button>
          </>
        )}
      </Sheet>
      <DatesSheet
        key={data.trip.startDate + data.trip.endDate}
        open={dates}
        onClose={() => setDates(false)}
        start={data.trip.startDate}
        end={data.trip.endDate}
        action="Save"
        onPick={(startDate, endDate) => {
          setTripDates.mutate({ ...session.auth, tripId, startDate, endDate });
          setDates(false);
        }}
      />
    </>
  );
}
