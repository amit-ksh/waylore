import { useMutation } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import { go, reason } from "../lib";
import { useSession } from "../session";
import type { TabProps } from "../Trip";

export default function Plans({ data, tripId }: TabProps) {
  const session = useSession();
  const organiser = data.me.role === "organiser";
  const generate = useMutation({ mutationFn: useConvexMutation(api.planning.generate) });
  const vote = useMutation({ mutationFn: useConvexMutation(api.planning.vote) });
  const choose = useMutation({ mutationFn: useConvexMutation(api.planning.choose), onSuccess: () => go(`/trip/${tripId}?tab=quests`) });
  const reopen = useMutation({ mutationFn: useConvexMutation(api.planning.reopen) });
  const error = generate.error ?? vote.error ?? choose.error ?? reopen.error;
  const waiting = data.members.filter((m) => !m.answered).map((m) => m.name);
  const voted = data.plans.reduce((n, p) => n + p.votes, 0);
  const top = Math.max(0, ...data.plans.map((p) => p.votes));

  if (data.trip.status === "planning")
    return (
      <div className="glass empty">
        <h2>{data.trip.building ? "Building your plans…" : "Ready for plans?"}</h2>
        {data.trip.building ? (
          <div className="skeleton" />
        ) : (
          <>
            <p className="muted">{waiting.length ? `Still waiting for ${waiting.join(", ")}. You can go ahead without them.` : "Everyone has answered."}</p>
            {organiser ? (
              <button className="btn" disabled={generate.isPending} onClick={() => generate.mutate({ ...session.auth, tripId })}>Make plans</button>
            ) : (
              <p>The organiser makes the plans.</p>
            )}
          </>
        )}
        {data.trip.planError && <p className="error">{data.trip.planError}</p>}
        {error && <p className="error">{reason(error)}</p>}
      </div>
    );

  return (
    <>
      <div className="row between">
        <p className="muted">{data.trip.status === "voting" ? `${voted} of ${data.members.length} voted` : "Plan locked in."}</p>
        {organiser && <button className="btn soft" onClick={() => reopen.mutate({ ...session.auth, tripId })}>Start planning again</button>}
      </div>
      {data.trip.planError && <p className="error">{data.trip.planError}</p>}
      {data.foodNeeds.length > 0 && <p className="small muted">Food needs in your crew: {data.foodNeeds.join("; ")}. Check menus; plans do not verify them.</p>}
      {error && <p className="error">{reason(error)}</p>}
      <div className="three">
        {data.plans.map((plan) => (
          <motion.article layout key={plan._id} className={`glass ${plan.yours ? "chosen" : ""}`} whileHover={{ y: -4 }}>
            <h2>{plan.title}</h2>
            <p className="row">
              <span className="pill soft">{plan.stops.length} stops</span>
              {plan.estCost !== undefined && <span className="pill soft">about {plan.estCost} {plan.currency} a day, AI estimate</span>}
              <span className={`pill ${plan.votes === top && top > 0 ? "yellow" : "soft"}`}>{plan.votes} vote{plan.votes === 1 ? "" : "s"}</span>
            </p>
            <ol className="stops">
              {plan.stops.map(({ day, stop }) => (
                <li key={stop.externalId}><span className="muted small">Day {day}</span> {stop.name}</li>
              ))}
            </ol>
            {plan.reasons.map((r) => <p key={r} className="small muted">✓ {r}</p>)}
            {data.trip.status === "voting" && (
              <div className="row actions">
                <button className={`btn ${plan.yours ? "soft" : ""}`} onClick={() => vote.mutate({ ...session.auth, tripId, planId: plan._id })}>{plan.yours ? "Your vote" : "Vote"}</button>
                {organiser && <button className="btn dark" disabled={choose.isPending} onClick={() => choose.mutate({ ...session.auth, tripId, planId: plan._id })}>Lock in</button>}
              </div>
            )}
          </motion.article>
        ))}
      </div>
    </>
  );
}
