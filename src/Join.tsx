import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { go, reason, shortDate } from "./lib";
import { useSession } from "./session";
import Shell, { SignInNeeded } from "./Shell";

export default function Join({ code }: { code: string }) {
  const session = useSession();
  const { data, isPending } = useQuery(convexQuery(api.trips.invite, { inviteCode: code }));
  const join = useMutation({ mutationFn: useConvexMutation(api.trips.join), onSuccess: (id) => go(`/trip/${id}`) });
  return (
    <Shell active="trips">
      {isPending ? (
        <div className="glass skeleton" />
      ) : !data ? (
        <div className="glass empty">This invite link no longer works. Ask for a new one.</div>
      ) : (
        <div className="glass empty">
          <h1 className="city">Join the {data.name}</h1>
          <p className="muted">{shortDate(data.startDate)} to {shortDate(data.endDate)}</p>
          {!session.ready ? (
            <SignInNeeded />
          ) : (
            <form
              className="namebar"
              onSubmit={(e) => {
                e.preventDefault();
                session.rename(String(new FormData(e.currentTarget).get("name")));
                join.mutate({ ...session.auth, inviteCode: code });
              }}
            >
              <label>Your name<input name="name" defaultValue={session.name} maxLength={40} required /></label>
              <button className="btn" disabled={join.isPending}>Join trip</button>
            </form>
          )}
          {join.isError && <p className="error">{reason(join.error)}</p>}
        </div>
      )}
    </Shell>
  );
}
