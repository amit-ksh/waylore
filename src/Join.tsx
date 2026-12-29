import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { Hud } from "./Hud";
import { datesText, go, reason } from "./lib";
import { Panel } from "./Panel";
import { useSession } from "./session";
import { SignInCard } from "./Trips";
import { Credit, Logo, Photo, Says } from "./ui";
import { useScene } from "./world/scene";

export default function Join({ code }: { code: string }) {
  const session = useSession();
  const { data, isPending } = useQuery(convexQuery(api.trips.invite, { inviteCode: code }));
  const join = useMutation({ mutationFn: useConvexMutation(api.trips.join), onSuccess: (id) => go(`/trip/${id}`, true) });
  useScene({ place: null, pins: [] }, []);
  return (
    <>
      <Hud><Logo /></Hud>
      <Panel label="Invitation" fit pip={data ? "wave" : undefined}>
        {isPending ? (
          <div className="waiting" style={{ height: 260 }} />
        ) : !data ? (
          <div className="stack">
            <h1>This invite no longer works</h1>
            <Says pose="oops">Ask whoever sent it for a new link.</Says>
            <button className="btn soft" onClick={() => go("/")}>Go to the map</button>
          </div>
        ) : (
          <div className="stack" style={{ gap: 18 }}>
            <section className="photo" style={{ aspectRatio: "16 / 10", justifyContent: "flex-end", gap: 4 }}>
              <Photo photo={data.photo} kind="flag" big eager />
              <p style={{ fontWeight: 600 }}>You're invited</p>
              <h1 style={{ fontSize: 30 }}>{data.name}</h1>
              <p>{datesText(data.startDate, data.endDate)}</p>
              <Credit photo={data.photo} />
            </section>
            {!session.ready ? (
              <SignInCard text="Sign in to join the crew." />
            ) : (
              <form
                className="stack"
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
                <button className="btn full" disabled={join.isPending}>Join trip</button>
                {join.isError && <p className="error" role="alert">{reason(join.error)}</p>}
              </form>
            )}
          </div>
        )}
      </Panel>
    </>
  );
}
