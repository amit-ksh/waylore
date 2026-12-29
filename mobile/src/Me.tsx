import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { useState } from "react";
import { Keyboard, Pressable, View } from "react-native";
import { api } from "../../convex/_generated/api";
import { badgesOf, isWon, levelOf } from "../../shared/play";
import { Hud } from "./Hud";
import { Card } from "./Panel";
import { go } from "./router";
import { useSession } from "./session";
import { c, s } from "./theme";
import { Today } from "./Today";
import { SignInCard } from "./Trips";
import { Btn, Field, H1, H2, Logo, Photo, Pip, Quiet, Ring, T, Toy, useToast } from "./ui";
import { useScene, type Pin } from "./world/scene";

/** The passport: level, badges and city stamps, all from real check-ins. */
export default function Me() {
  const session = useSession();
  const toast = useToast();
  const [name, setName] = useState<string>();
  const { data } = useQuery(convexQuery(api.users.passport, session.ready ? session.auth : "skip"));
  const { data: known } = useQuery(convexQuery(api.cities.recent, {}));
  const been = data?.cities ?? [];
  const pins = (known ?? []).flatMap((x): Pin[] => (x.lat !== undefined && x.lng !== undefined && been.some((b) => b.key === x.key) ? [{ id: x.key, name: x.name, lat: x.lat, lng: x.lng, kind: "city", photo: x.photo, rank: 1 }] : []));
  useScene({ place: null, pins, onPick: (key) => go(`/city/${encodeURIComponent(key)}`) }, [pins.map((p) => p.id).join()]);
  const { level, title, left, progress } = levelOf(session.points);
  const badges = data ? badgesOf(data) : [];
  const save = () => {
    if (!name?.trim()) return;
    Keyboard.dismiss();
    session.rename(name);
    toast({ text: "Name saved" });
  };
  return (
    <>
      <Hud><Logo /></Hud>
      <Card label="Passport">
        {!session.ready ? <><H1>Passport</H1><SignInCard text="Sign in to earn XP, collect badges and play with friends." /></> : (
          <View style={{ gap: 22 }}>
            <View style={[s.row, { gap: 16, padding: 16, borderRadius: 24, backgroundColor: c.ink }]}>
              <Ring value={progress} size={92} track="rgba(255,255,255,0.2)" fill={c.lime}><Pip size={70} /></Ring>
              <View style={s.grow}><H1 size={24} color="#fff" numberOfLines={1}>{session.name}</H1><T w={600} color={c.lime}>Level {level}, {title}</T><T size={14} color="#e4e9dc">{session.points} XP, {left} to level {level + 1}</T></View>
            </View>
            <Today />
            <View style={{ gap: 12 }}>
              <View style={[s.row, s.apart]}><H2>Badges</H2><Quiet>{badges.filter(isWon).length} of {badges.length}</Quiet></View>
              <View style={[s.row, s.wrap, { gap: 10, alignItems: "stretch" }]}>
                {badges.map((b) => (
                  <View key={b.id} accessible accessibilityLabel={`${b.name}. ${isWon(b) ? "Earned" : b.how}`} style={{ flexBasis: "30%", flexGrow: 1, alignItems: "center", gap: 4, paddingVertical: 13, paddingHorizontal: 6, borderRadius: 22, backgroundColor: isWon(b) ? c.lime : c.well }}>
                    <Toy name={b.toy} size={54} dim={!isWon(b)} />
                    <T w={700} size={14} style={{ textAlign: "center" }}>{b.name}</T>
                    <T size={12} color={isWon(b) ? c.ink : c.ink2} style={{ textAlign: "center", lineHeight: 15 }}>{isWon(b) ? "Earned" : b.need > 1 && b.have ? `${b.have} of ${b.need}` : b.how}</T>
                  </View>
                ))}
              </View>
            </View>
            {been.length > 0 && (
              <View style={{ gap: 12 }}>
                <H2>City stamps</H2>
                {been.map((x) => <Pressable key={x.key} accessibilityRole="button" onPress={() => go(`/city/${encodeURIComponent(x.key)}`)} style={[s.row, { gap: 12 }]}><Photo photo={x.photo} kind="suitcase" style={{ width: 54, height: 54, borderRadius: 16 }} /><View><T w={700}>{x.name}</T><Quiet>{x.visits} {x.visits === 1 ? "quest" : "quests"} done</Quiet></View></Pressable>)}
              </View>
            )}
            <View style={{ gap: 8 }}>
              <T w={700}>Your name, as your crew sees it</T>
              <Field label="Your name" value={name ?? session.name} onChangeText={setName} maxLength={40} autoComplete="given-name" returnKeyType="done" onSubmitEditing={save} right={<Btn small tone="dark" label="Save" onPress={save} />} />
            </View>
            {session.workos ? <Btn tone="soft" label="Sign out" onPress={session.signOut} /> : <Quiet>Your quests are kept with this phone.</Quiet>}
          </View>
        )}
      </Card>
    </>
  );
}
