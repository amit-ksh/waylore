import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { Pressable, View } from "react-native";
import { api } from "../../convex/_generated/api";
import { datesText } from "../../shared/play";
import { Hud, Level } from "./Hud";
import { useKept, useSavedCities } from "./offline";
import { Card } from "./Panel";
import { go } from "./router";
import { useSession } from "./session";
import { c, s } from "./theme";
import { Btn, H1, Logo, Photo, Quiet, Ring, Says, T, Waiting } from "./ui";
import { useScene, type Pin } from "./world/scene";

const stage = (t: { roam: boolean; status: "planning" | "voting" | "active" }) => (t.roam ? "Free roam" : { planning: "Planning", voting: "Voting", active: "On the quest" }[t.status]);

export default function Trips() {
  const session = useSession();
  const live = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip")).data;
  const data = useKept(session.ready ? "trips" : undefined, live, useSavedCities().length > 0);
  const pins = (data ?? []).flatMap((t): Pin[] => (t.lat === undefined || t.lng === undefined ? [] : [{ id: t._id, name: t.name, lat: t.lat, lng: t.lng, kind: "city", photo: t.photo, rank: 1 }]));
  useScene({ place: null, pins, onPick: (id) => go(`/trip/${id}`) }, [pins.map((p) => p.id).join()]);
  return (
    <>
      <Hud><View style={[s.row, s.apart]}><Logo /><Level /></View></Hud>
      <Card label="Quest log">
        <H1>Quest log</H1>
        {!session.ready ? <SignInCard text="Sign in and your quests follow you to every device." />
          : !data ? <><Waiting height={110} /><Waiting height={110} /></>
          : data.length === 0 ? <><Says pose="sleep" text="Nothing here yet. Start a side quest anywhere on the map and I'll keep track of it." /><Btn label="Find a city" onPress={() => go("/")} /></>
          : data.map((t) => (
            <Pressable key={t._id} accessibilityRole="button" accessibilityLabel={`${t.name}, ${stage(t)}, ${t.done} of ${t.quests} done`} onPress={() => go(`/trip/${t._id}`)} style={[s.row, { height: 112, padding: 8, paddingRight: 14, borderRadius: 24, backgroundColor: c.well }]}>
              <Photo photo={t.photo} kind="flag" style={{ width: 96, height: 96, borderRadius: 18 }} />
              <View style={[s.grow, { gap: 4 }]}><T w={700} size={18} numberOfLines={2} style={{ lineHeight: 21 }}>{t.name}</T><Quiet>{t.roam ? stage(t) : `${stage(t)}, ${datesText(t.startDate, t.endDate)}`}</Quiet></View>
              <Ring value={t.quests ? t.done / t.quests : 0} size={54}><T w={700} size={13} allowFontScaling={false}>{t.done}/{t.quests}</T></Ring>
            </Pressable>
          ))}
      </Card>
    </>
  );
}
export function SignInCard({ text }: { text: string }) {
  const session = useSession();
  return session.workos ? <><Says pose="wave" text={text} /><Btn label={session.busy ? "One moment" : "Sign in"} disabled={session.busy} onPress={session.signIn} /></> : <Waiting height={120} />;
}
