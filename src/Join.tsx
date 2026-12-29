import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { datesText, go, reason } from "./lib";
import { useSession } from "./session";
import { SignInCard } from "./Trips";
import { Credit, Photo } from "./ui";

export default function Join({ code }: { code: string }) {
  const session = useSession();
  const { data, isPending } = useQuery(convexQuery(api.trips.invite, { inviteCode: code }));
  const join = useMutation({ mutationFn: useConvexMutation(api.trips.join), onSuccess: (id) => go(`/trip/${id}`, true) });

  if (isPending) return <main className="page"><div className="waiting" style={{ height: 320, marginTop: 24 }} /></main>;
  if (!data)
    return (
      <main className="page stack" style={{ paddingTop: 28 }}>
        <h1>This invite link no longer works</h1>
        <p className="quiet">Ask whoever sent it for a new one.</p>
        <button className="btn soft" style={{ justifySelf: "start" }} onClick={() => go("/")}>Go home</button>
      </main>
    );
  return (
    <main className="page stack wide">
      <section className="photo cover on-photo" style={{ justifyContent: "flex-end" }}>
        <Photo photo={data.photo} big eager />
        <div className="stack" style={{ gap: 8 }}>
          <p>You're invited</p>
          <h1>{data.name}</h1>
          <p>{datesText(data.startDate, data.endDate)}</p>
          <Credit photo={data.photo} />
        </div>
      </section>
      {!session.ready ? (
        <SignInCard text="Sign in to join this trip." />
      ) : (
        <form
          className="stack"
          style={{ maxWidth: 480 }}
          onSubmit={(e) => {
            e.preventDefault();
            session.rename(String(new FormData(e.currentTarget).get("name")));
            join.mutate({ ...session.auth, inviteCode: code });
          }}
        >
          <label className="label">
            Your name
            <span className="field"><input name="name" defaultValue={session.name === "Traveller" ? "" : session.name} placeholder="So your crew knows you" maxLength={40} required autoComplete="given-name" /></span>
          </label>
          <button className="btn" disabled={join.isPending}>Join trip</button>
          {join.isError && <p className="error" role="alert">{reason(join.error)}</p>}
        </form>
      )}
    </main>
  );
}
