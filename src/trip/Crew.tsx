import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import { go } from "../lib";
import { useSession } from "../session";
import type { TabProps } from "../Trip";

export default function Crew({ data, tripId }: TabProps) {
  const session = useSession();
  const reset = useMutation({ mutationFn: useConvexMutation(api.trips.resetInvite) });
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/join/${data.trip.inviteCode}`;

  return (
    <div className="columns">
      <section className="glass">
        <h2>Invite your crew</h2>
        <p className="muted">Anyone with this link can join.</p>
        <input className="field" readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
        <div className="row actions">
          <button
            className="btn"
            onClick={async () => {
              try {
                if (navigator.share) await navigator.share({ title: data.trip.name, url: link });
                else {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                }
              } catch {
                // Closing the share sheet is not an error.
              }
            }}
          >
            {copied ? "Copied" : "Share link"}
          </button>
          {data.me.role === "organiser" && (
            <button className="btn soft" onClick={() => reset.mutate({ ...session.auth, tripId })}>Make a new link</button>
          )}
        </div>
      </section>
      <section className="glass">
        <h2>Crew</h2>
        {session.name === "Traveller" && (
          <form
            className="askbar"
            onSubmit={(e) => {
              e.preventDefault();
              session.rename(String(new FormData(e.currentTarget).get("name")));
            }}
          >
            <input name="name" aria-label="Your name" placeholder="Add your name so your crew knows you" maxLength={40} required />
            <button className="btn">Save</button>
          </form>
        )}
        <ul className="people">
          {data.members.map((m) => (
            <li key={m.id}>
              <span className="avatar">{m.name.slice(0, 1).toUpperCase()}</span>
              <div className="grow">
                <b>{m.name}{m.you && " (you)"}</b>
                <span className="muted small">{m.role === "organiser" ? "Organiser" : "Friend"} · {m.points} points</span>
              </div>
              <span className={`pill ${m.answered ? "green" : "soft"}`}>{m.answered ? "Answered" : "Waiting"}</span>
            </li>
          ))}
        </ul>
        <button className="btn" onClick={() => go(`/trip/${tripId}?tab=wishes`)}>Add your wishes</button>
      </section>
    </div>
  );
}
