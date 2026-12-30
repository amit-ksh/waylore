import { Fragment, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import { dayText, go, money, nearestCard, reason } from "../lib";
import { useSession } from "../session";
import type { TabProps, TripData } from "../Trip";
import { Icon, Photo, Round, Says, Tile, useToast, type Picture } from "../ui";
import { useDay } from "../world/route";
import { Travel, spots } from "./Travel";
import { useScene, type Pin } from "../world/scene";
import { inOrder, pinsKey, pinsOf, placeOf } from "./scene";
import Wishes from "./Wishes";

export default function Plan(props: TabProps) {
  const { status, building, roam } = props.data.trip;
  if (roam) return <Roaming {...props} />;
  if (building) return <Building {...props} />;
  return status === "planning" ? <Prepare {...props} /> : <Vote {...props} />;
}

function useTripScene(data: TripData) {
  const pins = pinsOf(inOrder(data));
  useScene({ place: placeOf(data), pins }, [pinsKey(pins), data.city.lat]);
}

function Roaming({ data, frame, pickDates }: TabProps) {
  useTripScene(data);
  return frame(
    <div className="stack">
      <Says pose="think">You're roaming free. Give me your dates and I'll build full days around what you've saved.</Says>
      {data.me.role === "organiser" && <button className="btn full" onClick={pickDates}>Pick dates</button>}
    </div>,
  );
}

function Building({ data, frame }: TabProps) {
  useTripScene(data);
  return frame(<Says pose="search" busy><p className="mid">Building three plans</p><p>Balancing everyone's wishes, budgets and the walk between stops.</p></Says>);
}

function Prepare({ data, tripId, invite, frame }: TabProps) {
  const session = useSession();
  const toast = useToast();
  const [wishing, setWishing] = useState(false);
  const generate = useMutation({ mutationFn: useConvexMutation(api.planning.generate) });
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest), onError: (e) => toast({ text: reason(e) }) });
  const waiting = data.members.filter((m) => !m.answered);
  const organiser = data.me.role === "organiser";
  const alone = data.members.length === 1;
  const { mine } = data;
  useTripScene(data);

  return (
    <>
      {frame(
        <div className="stack" style={{ gap: 22 }}>
          {mine ? (
            <section className="card stack">
              <div className="row apart"><h2>Your wishes</h2><button className="link" onClick={() => setWishing(true)}>Change</button></div>
              <div className="row wrap" style={{ gap: 7 }}>
                {mine.interests.map((i) => <span key={i} className="pill lime">{i}</span>)}
                <span className="pill" style={{ background: "#fff" }}>{mine.pace === "easy" ? "Easy days" : "Full days"}</span>
                {mine.foodNeeds && <span className="pill" style={{ background: "#fff" }}>{mine.foodNeeds}</span>}
                <span className="pill" style={{ background: "#fff" }}><Icon name="lock" /> {mine.dailyLimit ? `${money(mine.dailyLimit, data.city.currency)} a day, only you see this` : "No budget set"}</span>
              </div>
            </section>
          ) : (
            <section className="card lime stack">
              <h2>What do you want from this trip?</h2>
              <p>Say it or tap it. Your budget stays private.</p>
              <button className="btn dark full" onClick={() => setWishing(true)}><Icon name="mic" /> Add your wishes</button>
            </section>
          )}
          <section className="stack">
            <p className="quiet">
              {alone
                ? mine ? "I'll build three ways to spend your days. Invite people first if they should have a say." : "Wishes make the plans fit you. Without them you get the best known places."
                : organiser
                ? waiting.length ? `Waiting for ${waiting.map((m) => (m.you ? "you" : m.name)).join(", ")}. You can go ahead anyway.` : "Everyone is ready. Time to turn the wishes into plans."
                : "The organiser makes the plans, then everyone votes."}
            </p>
            {organiser && <button className={`btn full ${mine ? "" : "soft"}`} disabled={generate.isPending} onClick={() => generate.mutate({ ...session.auth, tripId })}>Make plans</button>}
            {(generate.isError || data.trip.planError) && <p className="error" role="alert">{generate.isError ? reason(generate.error) : data.trip.planError}</p>}
          </section>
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
        </div>,
      )}
      <Wishes open={wishing} onClose={() => setWishing(false)} data={data} tripId={tripId} />
    </>
  );
}

function Vote({ data, tripId, frame }: TabProps) {
  const session = useSession();
  const row = useRef<HTMLDivElement>(null);
  const settle = useRef(0);
  const [at, setAt] = useState(0);
  const vote = useMutation({ mutationFn: useConvexMutation(api.planning.vote) });
  const choose = useMutation({ mutationFn: useConvexMutation(api.planning.choose), onSuccess: () => go(`/trip/${tripId}?tab=quest`) });
  const reopen = useMutation({ mutationFn: useConvexMutation(api.planning.reopen) });
  const organiser = data.me.role === "organiser";
  const voting = data.trip.status === "voting";
  const alone = data.members.length === 1;
  const voted = data.plans.reduce((n, p) => n + p.votes, 0);
  const top = Math.max(1, ...data.plans.map((p) => p.votes));
  const error = vote.error ?? choose.error ?? reopen.error;

  // The plan being looked at is drawn on the map.
  const shown = data.plans[Math.min(at, data.plans.length - 1)];
  const pins = (shown?.stops ?? []).flatMap(({ stop }, i): Pin[] => (stop.lat === undefined || stop.lng === undefined ? [] : [{ id: `${shown!._id}${stop.externalId}`, lat: stop.lat, lng: stop.lng, name: stop.name, kind: stop.kind, photo: stop.photo, number: i + 1, rank: 100 - i }]));
  const { data: route } = useDay(shown ? spots(shown.stops.filter((s) => s.day === shown.stops[0]?.day).map((s) => s.stop)) : null);
  useScene({ place: placeOf(data) ?? (pins[0] ? { key: data.trip.cityKey, lat: pins[0].lat, lng: pins[0].lng } : null), pins, line: route?.line }, [pinsKey(pins), route, data.city.lat]);
  const swiped = () => {
    clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const i = nearestCard(row.current);
      if (i !== undefined) setAt(i);
    }, 140);
  };

  return frame(
    <div className="stack" style={{ gap: 16 }}>
      <div className="row apart">
        <div>
          <h2>{voting ? "Which one?" : "The plan is set"}</h2>
          <p className="quiet small">{!voting ? "Your quest has started. Change any day from the Quest tab." : alone ? "Choose one to start from. You can change any day afterwards." : `${voted} of ${data.members.length} voted`}</p>
        </div>
        {organiser && <button className="btn small soft" onClick={() => reopen.mutate({ ...session.auth, tripId })}>Plan again</button>}
      </div>
      {error && <p className="error" role="alert">{reason(error)}</p>}
      <div className="plans" ref={row} onScroll={swiped}>
        {data.plans.map((plan, i) => (
          <article key={plan._id} className={`card plan ${plan === shown ? "on" : ""}`} onPointerEnter={(e) => e.pointerType === "mouse" && setAt(i)} onFocus={() => setAt(i)}>
            <Collage plan={plan} city={data.city.photo} />
            <div>
              <div className="row apart">
                <h3 style={{ fontSize: 20 }}>{alone && plan.title === "Crew favourites" ? "Best match" : plan.title}</h3>
                {!alone && <span className={`pill ${plan.votes === top ? "lime" : ""}`} style={plan.votes === top ? undefined : { background: "#fff" }}>{plan.votes} {plan.votes === 1 ? "vote" : "votes"}</span>}
              </div>
              <p className="quiet small" style={{ marginTop: 4 }}>{plan.estCost !== undefined ? `About ${money(plan.estCost, plan.currency)} a day each, an AI estimate` : "No cost estimate"}</p>
            </div>
            {voting && (
              <div className="row">
                {!alone && <button className={`btn small grow ${plan.yours ? "white" : ""}`} onClick={() => vote.mutate({ ...session.auth, tripId, planId: plan._id })}>{plan.yours ? <><Icon name="check" /> Your vote</> : "Vote"}</button>}
                {organiser && <button className={`btn small grow ${alone ? "" : "dark"}`} disabled={choose.isPending} onClick={() => choose.mutate({ ...session.auth, tripId, planId: plan._id })}>{alone ? "Choose this plan" : "Lock in"}</button>}
              </div>
            )}
            {[...new Set(plan.stops.map((s) => s.day))].map((d) => (
              <Travel key={d} stops={plan.stops.filter((s) => s.day === d).map((s) => s.stop)} show={plan === shown}>
                {(leg, total) => (
                  <div className="day">
                    <p>{dayText(data.trip.startDate, d)}{total && <span className="total">{total}</span>}</p>
                    <ul>
                      {plan.stops.filter((s) => s.day === d).map(({ stop }) => (
                        <Fragment key={stop.externalId}>
                          <li><Tile kind={stop.kind} photo={stop.photo} size={36} /> <span className="grow">{stop.name}</span></li>
                          {leg(stop.externalId)}
                        </Fragment>
                      ))}
                    </ul>
                  </div>
                )}
              </Travel>
            ))}
            {plan.reasons.length > 0 && <ul className="small quiet stack" style={{ gap: 4 }}>{plan.reasons.map((r) => <li key={r} className="row" style={{ gap: 6, alignItems: "flex-start" }}><Icon name="check" /> {r}</li>)}</ul>}
          </article>
        ))}
      </div>
      {data.foodNeeds.length > 0 && <p className="card small"><span className="mid">Food needs in your crew:</span> {data.foodNeeds.join("; ")}. Plans cannot check menus, so ask before you order.</p>}
      {data.trip.planError && <p className="card small">{data.trip.planError}</p>}
    </div>,
  );
}

function Collage({ plan, city }: { plan: TripData["plans"][number]; city: Picture }) {
  const own = plan.stops.flatMap((s) => (s.stop.photo ? [s.stop.photo] : [])).slice(0, 3);
  const photos = own.length ? own : [city];
  return <div className="collage">{photos.map((p, i) => <div key={p?.url ?? i}><Photo photo={p} kind="flag" /></div>)}</div>;
}
