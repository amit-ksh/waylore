import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { Pressable, ScrollView, View } from "react-native";
import { api } from "../../convex/_generated/api";
import CitySearch from "./CitySearch";
import { Hud, Level } from "./Hud";
import { useKept, useOnline, useSavedCities } from "./offline";
import { Card } from "./Panel";
import { go } from "./router";
import { useSession } from "./session";
import { c, s } from "./theme";
import { useToday } from "./Today";
import { Btn, H1, Icon, Logo, Photo, Pill, Quiet, Ring, T, Toy } from "./ui";
import { useScene, type Pin } from "./world/scene";

export default function Home() {
  const session = useSession();
  const online = useOnline();
  const saved = useSavedCities();
  const today = useToday();
  const { data: cities } = useQuery(convexQuery(api.cities.recent, {}));
  const live = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip")).data;
  const trips = useKept(session.ready ? "trips" : undefined, live, useSavedCities().length > 0);
  const open = (key: string) => go(`/city/${encodeURIComponent(key)}`);
  const pins = (cities ?? []).flatMap((x): Pin[] => (x.lat === undefined || x.lng === undefined ? [] : [{ id: x.key, name: x.name, lat: x.lat, lng: x.lng, kind: "city", photo: x.photo, rank: 1 }]));
  useScene({ place: null, pins, onPick: open }, [pins.map((p) => p.id + Boolean(p.photo)).join()]);
  const next = trips?.find((t) => t.quests > t.done) ?? trips?.[0];
  const left = today?.challenges.filter((x) => x.have < x.need).length ?? 0;
  return (
    <>
      <Hud><View style={[s.row, s.apart]}><Logo /><Level /></View></Hud>
      <Card label="Where to" pip="wave">
        <H1 size={28}>Where to next?</H1>
        {online ? <CitySearch /> : <View style={s.card}><T>You're offline. {saved.length ? "Your saved cities still work." : "Save a city while you're connected, and it opens here without a signal."}</T></View>}
        {!online && saved.map((x) => <Btn key={x.key} label={`Open ${x.name}`} onPress={() => open(x.key)} />)}
        {next && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Carry on with ${next.name}, ${next.done} of ${next.quests} done`} onPress={() => go(`/trip/${next._id}`)} style={[s.row, { gap: 14, padding: 12, borderRadius: 24, backgroundColor: c.ink }]}>
            <Ring value={next.quests ? next.done / next.quests : 0} size={54} track="rgba(255,255,255,0.2)" fill={c.lime}><T w={700} size={14} color="#fff" allowFontScaling={false}>{next.done}/{next.quests}</T></Ring>
            <View style={s.grow}><T size={14} color="#dfe5d6">Carry on</T><T w={700} size={18} color="#fff" numberOfLines={1}>{next.name}</T></View>
            <Pill label="Play" bg={c.lime} style={{ alignSelf: "center" }} />
          </Pressable>
        )}
        {online && today && (today.streak > 0 || next) && (
          <Pressable accessibilityRole="button" onPress={() => go("/me")} style={[s.row, { minHeight: 44 }]}>
            <Toy name="flame" size={34} />
            <T style={s.grow}><T w={700}>{today.streak ? `${today.streak}-day streak` : "Start a streak"}</T><T color={c.ink2}> · {left ? `${left} ${left === 1 ? "challenge" : "challenges"} left` : "all challenges done"}</T></T>
            <Icon name="next" />
          </Pressable>
        )}
        {!next && online && <Quiet size={16}>Name a city and Pip finds the side quests: what to see, taste and try, each one a pin you can walk to.</Quiet>}
        {online && Boolean(cities?.length) && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>
            {cities!.map((x) => (
              <Pressable key={x.key} accessibilityRole="button" accessibilityLabel={`Open ${x.name}`} onPress={() => open(x.key)} style={[s.row, { gap: 8, height: 44, paddingLeft: 5, paddingRight: 16, borderRadius: 22, backgroundColor: c.well }]}><Photo photo={x.photo} kind="flag" style={{ width: 34, height: 34, borderRadius: 17 }} /><T w={600} size={15}>{x.name}</T></Pressable>
            ))}
          </ScrollView>
        )}
      </Card>
    </>
  );
}
