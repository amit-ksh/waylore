import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import { dayText, go, money, reason } from "../lib";
import { useSession } from "../session";
import type { TabProps, TripData } from "../Trip";
import { Contours, Icon, Photo, Round, Tile, useToast, type Picture } from "../ui";
import Wishes from "./Wishes";

export default function Plan(props: TabProps) {
  const { status, building } = props.data.trip;
  if (building) return <Building />;
  return status === "planning" ? <Prepare {...props} /> : <Vote {...props} />;
}

const Building = () => (
  <div className="waiting" style={{ padding: "56px 24px", textAlign: "center" }} aria-live="polite">
    <h2 className="dots">Building three plans</h2>
    <p className="quiet" style={{ marginTop: 8 }}>Balancing everyone's wishes, budgets and the distance between stops.</p>
  </div>
);

function Prepare({ data, tripId, invite }: TabProps) {
  const session = useSession();
  const toast = useToast();
  const [wishing, setWishing] = useState(false);
  const generate = useMutation({ mutationFn: useConvexMutation(api.planning.generate) });
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest), onError: (e) => toast({ text: reason(e) }) });
  const waiting = data.members.filter((m) => !m.answered);
  const organiser = data.me.role === "organiser";
  const alone = data.members.length === 1;
  const { mine } = data;

  return (
    <div className="two">
      <div className="stack">
        <section className={`card stack ${mine ? "" : "sun"}`}>
          <div className="row apart">
            <h2>{mine ? "Your wishes" : "What do you want from this trip?"}</h2>
            {mine && <button className="link" onClick={() => setWishing(true)}>Change</button>}
          </div>
          {mine ? (
            <div className="row wrap">
              {mine.interests.map((i) => <span key={i} className="pill mint">{i}</span>)}
              <span className="pill">{mine.pace === "easy" ? "Easy days" : "Full days"}</span>
              {mine.foodNeeds && <span className="pill">{mine.foodNeeds}</span>}
              <span className="pill"><Icon name="lock" /> {mine.dailyLimit ? `${money(mine.dailyLimit, data.city.currency)} a day, only you see this` : "No budget set"}</span>
            </div>
          ) : (
            <>
              <p>Say it or tap it. Your budget stays private.</p>
              <button className="btn dark" style={{ justifySelf: "start" }} onClick={() => setWishing(true)}><Icon name="mic" /> Add your wishes</button>
            </>
          )}
        </section>

        <section>
          <div className="section-head"><h2>Places you picked</h2><button className="link" onClick={() => go(`/explore?city=${encodeURIComponent(data.trip.cityKey)}`)}>Add places</button></div>
          {data.quests.length ? (
            <ul className="rows">
              {data.quests.map((q) => (
                <li key={q._id}>
                  <Tile kind={q.stop.kind} photo={q.stop.photo} />
                  <h3 className="grow">{q.stop.name}</h3>
                  <Round icon="close" label={`Remove ${q.stop.name}`} tone="soft" onClick={() => remove.mutate({ ...session.auth, tripId, questId: q._id })} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="quiet">None yet. That's fine: the plans will suggest some.</p>
          )}
        </section>
      </div>

      <div className="stack">
        <section>
          <div className="section-head"><h2>Crew</h2><button className="link" onClick={invite}>Invite</button></div>
          <ul className="rows">
            {data.members.map((m) => (
              <li key={m.id}>
                <span className="face">{m.name.slice(0, 1).toUpperCase()}</span>
                <span className="grow"><h3>{m.name}{m.you && " (you)"}</h3><span className="small quiet">{m.role === "organiser" ? "Organiser" : "Friend"}</span></span>
                <span className={`pill ${m.answered ? "mint" : ""}`}>{m.answered ? "Ready" : "Thinking"}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card stack">
          <h2>{alone ? (mine ? "Ready when you are" : "Plan it now, or add wishes first") : waiting.length ? "Not everyone is ready" : "Everyone is ready"}</h2>
          <p className="quiet">
            {alone
              ? mine
                ? "We'll build three ways to spend your days. Invite people first if they should have a say."
                : "Wishes make the plans fit you. Without them you get the city's best known places."
              : organiser
              ? waiting.length
                ? `Waiting for ${waiting.map((m) => (m.you ? "you" : m.name)).join(", ")}. You can go ahead anyway.`
                : "Time to turn the wishes into plans."
              : "The organiser makes the plans, then everyone votes."}
          </p>
          {organiser && <button className="btn full" disabled={generate.isPending} onClick={() => generate.mutate({ ...session.auth, tripId })}>Make plans</button>}
          {(generate.isError || data.trip.planError) && <p className="error" role="alert">{generate.isError ? reason(generate.error) : data.trip.planError}</p>}
        </section>
      </div>
      <Wishes open={wishing} onClose={() => setWishing(false)} data={data} tripId={tripId} />
    </div>
  );
}

function Vote({ data, tripId }: TabProps) {
  const session = useSession();
  const vote = useMutation({ mutationFn: useConvexMutation(api.planning.vote) });
  const choose = useMutation({ mutationFn: useConvexMutation(api.planning.choose), onSuccess: () => go(`/trip/${tripId}?tab=quest`) });
  const reopen = useMutation({ mutationFn: useConvexMutation(api.planning.reopen) });
  const organiser = data.me.role === "organiser";
  const voting = data.trip.status === "voting";
  const alone = data.members.length === 1;
  const voted = data.plans.reduce((n, p) => n + p.votes, 0);
  const top = Math.max(1, ...data.plans.map((p) => p.votes));
  const error = vote.error ?? choose.error ?? reopen.error;

  return (
    <div className="stack">
      <div className="row apart wrap">
        <div>
          <h2>{voting ? "Which one?" : "The plan is set"}</h2>
          <p className="quiet">{!voting ? "Your quest has started." : alone ? "Choose the days that suit you." : `${voted} of ${data.members.length} voted`}</p>
        </div>
        {organiser && <button className="btn small soft" onClick={() => reopen.mutate({ ...session.auth, tripId })}>Plan again</button>}
      </div>
      {data.trip.planError && <p className="card flat">{data.trip.planError}</p>}
      {data.foodNeeds.length > 0 && <p className="card flat"><span className="mid">Food needs in your crew:</span> {data.foodNeeds.join("; ")}. Plans cannot check menus, so ask before you order.</p>}
      {error && <p className="error" role="alert">{reason(error)}</p>}
      <div className="plans">
        {data.plans.map((plan) => (
          <article key={plan._id} className={`card plan ${plan.yours ? "yours" : ""}`}>
            <Collage plan={plan} city={data.city.photo} />
            <div>
              <div className="row apart">
                <h3 style={{ fontSize: 20 }}>{alone && plan.title === "Crew favourites" ? "Best match" : plan.title}</h3>
                {!alone && <span className={`pill ${plan.votes === top ? "sun" : ""}`}>{plan.votes} {plan.votes === 1 ? "vote" : "votes"}</span>}
              </div>
              <p className="quiet small" style={{ marginTop: 6 }}>
                {plan.estCost !== undefined ? `About ${money(plan.estCost, plan.currency)} a day each, an AI estimate` : "No cost estimate"}
              </p>
            </div>
            {[...new Set(plan.stops.map((s) => s.day))].map((d) => (
              <div className="day" key={d}>
                <p>{dayText(data.trip.startDate, d)}</p>
                <ul className="stack" style={{ gap: 8 }}>
                  {plan.stops.filter((s) => s.day === d).map(({ stop }) => (
                    <li key={stop.externalId}><Tile kind={stop.kind} photo={stop.photo} /> <span className="grow">{stop.name}</span></li>
                  ))}
                </ul>
              </div>
            ))}
            {plan.reasons.length > 0 && <ul className="small quiet stack" style={{ gap: 4 }}>{plan.reasons.map((r) => <li key={r} className="row" style={{ gap: 6, alignItems: "flex-start" }}><Icon name="check" /> {r}</li>)}</ul>}
            {voting && (
              <div className="stack" style={{ gap: 8, marginTop: "auto" }}>
                {!alone && <button className={`btn full ${plan.yours ? "soft" : ""}`} onClick={() => vote.mutate({ ...session.auth, tripId, planId: plan._id })}>{plan.yours ? <><Icon name="check" /> Your vote</> : "Vote"}</button>}
                {organiser && <button className={`btn full ${alone ? "" : "dark"}`} disabled={choose.isPending} onClick={() => choose.mutate({ ...session.auth, tripId, planId: plan._id })}>{alone ? "Choose this plan" : "Lock in"}</button>}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

function Collage({ plan, city }: { plan: TripData["plans"][number]; city: Picture }) {
  const own = plan.stops.flatMap((s) => (s.stop.photo ? [s.stop.photo] : [])).slice(0, 3);
  const photos = own.length ? own : city ? [city] : [];
  return <div className="collage">{photos.length ? photos.map((p) => <Photo key={p.url} photo={p} />) : <Contours />}</div>;
}
