import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { View } from "react-native";
import { api } from "../../convex/_generated/api";
import { isoDay } from "../../shared/play";
import { useSession } from "./session";
import { c, s, soft } from "./theme";
import { H2, Icon, Quiet, T, Toy, Xp } from "./ui";

export function useToday() {
  const session = useSession();
  return useQuery(convexQuery(api.users.today, session.ready ? { ...session.auth, day: isoDay() } : "skip")).data;
}
const words = (streak: number, played: boolean) => (!streak ? "Finish a quest today to start a streak" : played ? "See you tomorrow to keep it going" : "Finish a quest today to keep it");
export const Done = () => <View accessible accessibilityLabel="Done" style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.green, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={17} color="#fff" /></View>;

/** Today's three challenges and the streak. */
export function Today() {
  const today = useToday();
  if (!today) return null;
  const { streak, playedToday, challenges } = today;
  return (
    <View style={{ gap: 14 }}>
      <View style={[s.card, s.row, { gap: 12, backgroundColor: soft.food }]}>
        <Toy name="flame" size={52} />
        <View style={s.grow}><T w={800} size={22}>{streak ? `${streak} ${streak === 1 ? "day" : "days"} in a row` : "No streak yet"}</T><T size={14}>{words(streak, playedToday)}</T></View>
      </View>
      <H2>Today's challenges</H2>
      {challenges.map((x) => (
        <View key={x.id} style={[s.row, { gap: 12 }]}>
          <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.well, alignItems: "center", justifyContent: "center" }}><Toy name={x.toy} size={34} /></View>
          <View style={s.grow}><T w={700}>{x.name}</T><Quiet>{x.have >= x.need ? "Done" : `${x.have} of ${x.need}`}</Quiet></View>
          {x.have >= x.need ? <Done /> : <Xp n={x.xp} />}
        </View>
      ))}
    </View>
  );
}
