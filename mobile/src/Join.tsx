import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useState } from "react";
import { View } from "react-native";
import { api } from "../../convex/_generated/api";
import { datesText, reason } from "../../shared/play";
import { Hud } from "./Hud";
import { Card } from "./Panel";
import { go } from "./router";
import { useSession } from "./session";
import { SignInCard } from "./Trips";
import { Btn, Credit, Err, Field, H1, Logo, Photo, Quiet, Says, T, Waiting } from "./ui";
import { useScene } from "./world/scene";

export default function Join({ code }: { code: string }) {
  const session = useSession();
  const [name, setName] = useState(session.name === "Traveller" ? "" : session.name);
  const { data, isPending } = useQuery(convexQuery(api.trips.invite, { inviteCode: code }));
  const join = useMutation({ mutationFn: useConvexMutation(api.trips.join), onSuccess: (id) => go(`/trip/${id}`, true) });
  useScene({ place: null, pins: [] }, []);
  const send = () => {
    session.rename(name);
    join.mutate({ ...session.auth, inviteCode: code });
  };
  return (
    <>
      <Hud><Logo /></Hud>
      <Card label="Invitation" pip={data ? "wave" : undefined}>
        {isPending ? <Waiting height={240} /> : !data ? <><H1>This invite no longer works</H1><Says pose="oops" text="Ask whoever sent it for a new link." /><Btn tone="soft" label="Go to the map" onPress={() => go("/")} /></> : (
          <>
            <Photo photo={data.photo} kind="flag" big style={{ height: 170, borderRadius: 24 }} />
            <View><T w={600}>You're invited</T><H1 size={28}>{data.name}</H1><Quiet size={16}>{datesText(data.startDate, data.endDate)}</Quiet><Credit photo={data.photo} color="#555e50" /></View>
            {!session.ready ? <SignInCard text="Sign in to join the crew." /> : (
              <>
                <Field label="Your name" placeholder="Your name, so your crew knows you" value={name} onChangeText={setName} maxLength={40} autoComplete="given-name" />
                <Btn label="Join trip" disabled={join.isPending || !name.trim()} onPress={send} />
                <Err text={join.isError ? reason(join.error) : undefined} />
              </>
            )}
          </>
        )}
      </Card>
    </>
  );
}
