import { useEffect, useMemo, useState } from "react";
import { Modal, ScrollView, StatusBar, useWindowDimensions, View } from "react-native";
import { Canvas, Fill, Shader, Skia } from "@shopify/react-native-skia";
import Animated, { Easing, FadeInDown, runOnJS, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { badgesOf, isWon, isoDay, levelOf, reason, type ToyName } from "../../shared/play";
import { takePhoto, upload } from "./media";
import { go } from "./router";
import { useSession } from "./session";
import { c, s } from "./theme";
import type { TripData } from "./Trip";
import { Bar, Btn, Err, H1, Link, Pip, T, Toy } from "./ui";
import { useHere } from "./world/location";

export type Won = { gained: number; verified: boolean; before: number; had: string[]; dailies: { id: string; name: string; xp: number; toy: ToyName }[]; streak: number };
const rays = Skia.RuntimeEffect.Make(`
uniform float2 mid; uniform float t; uniform float2 size;
half4 main(float2 p) {
  float2 d = p - mid; float far = length(d) / size.y;
  half3 col = mix(half3(0.985, 1.0, 0.88), half3(0.90, 0.985, 0.52), half(smoothstep(0.0, 0.32, far)));
  col = mix(col, half3(0.843, 0.965, 0.29), half(smoothstep(0.28, 0.7, far)));
  float a = fract((atan(d.y, d.x) + t) / 0.3927);
  float ray = smoothstep(0.0, 0.03, a) * smoothstep(0.42, 0.39, a) * smoothstep(0.75, 0.1, far);
  return half4(mix(col, half3(1.0), half(ray * 0.34)), 1.0);
}`)!;
const colours = ["#ff4f86", "#2f9bff", "#7a55f5", "#ff7a2f", "#10130f", "#ffffff"];

function Bit({ i }: { i: number }) {
  const { height, width } = useWindowDimensions();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(((i * 13) % 14) * 70, withTiming(1, { duration: 2400 + ((i * 7) % 12) * 140, easing: Easing.bezier(0.3, 0.4, 0.6, 1) }));
  }, []);
  const fall = useAnimatedStyle(() => ({ transform: [{ translateY: -30 + t.value * (height + 60) }, { translateX: t.value * (((i * 29) % 160) - 80) }, { rotate: `${t.value * (((i * 53) % 900) - 450)}deg` }] }));
  return <Animated.View style={[{ position: "absolute", top: 0, left: ((i * 37) % 100) / 100 * width, width: 11, height: 17, borderRadius: 3, backgroundColor: colours[i % colours.length] }, fall]} />;
}
const Award = ({ toy, small, name }: { toy: ToyName; small: string; name: string }) => (
  <View style={[s.row, { gap: 10, backgroundColor: "#fff", borderRadius: 22, paddingVertical: 8, paddingLeft: 10, paddingRight: 18 }]}><Toy name={toy} size={44} /><View><T size={13}>{small}</T><T w={700}>{name}</T></View></View>
);

/** The moment a quest is done. The numbers are the server's own. */
export default function Reward({ gained: quested, verified, before, had, dailies, streak, quest, tripId, cityKey, onClose }: Won & { quest: TripData["quests"][number]; tripId: Id<"trips">; cityKey: string; onClose: () => void }) {
  const session = useSession();
  const here = useHere();
  const calm = useReducedMotion();
  const screen = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const gained = quested + dailies.reduce((n, d) => n + d.xp, 0);
  const [shown, setShown] = useState(calm ? gained : 0);
  const [open, setOpen] = useState(true);
  const count = useSharedValue(0);
  const spin = useSharedValue(0);
  const { data: passport } = useQuery(convexQuery(api.users.passport, session.auth));
  const fresh = passport ? badgesOf(passport).filter((b) => isWon(b) && !had.includes(b.id)) : [];
  const now = levelOf(before + shown);
  const up = levelOf(before + gained).level > levelOf(before).level;
  useEffect(() => {
    if (calm) return;
    count.value = withDelay(500, withTiming(gained, { duration: 1300, easing: Easing.out(Easing.quad) }));
    spin.value = withRepeat(withTiming(2 * Math.PI, { duration: 40_000, easing: Easing.linear }), -1);
  }, []);
  useAnimatedReaction(() => Math.round(count.value), (n, was) => { if (n !== was && !calm) runOnJS(setShown)(n); });
  const uniforms = useDerivedValue(() => ({ mid: [screen.width / 2, screen.height * 0.27], t: spin.value, size: [screen.width, screen.height] }));
  const bits = useMemo(() => Array.from({ length: 34 }, (_, i) => i), []);

  const uploadUrl = useConvexMutation(api.checkins.uploadUrl);
  const checkIn = useConvexMutation(api.checkins.checkIn);
  const photo = useMutation({
    mutationFn: async () => {
      const uri = await takePhoto();
      if (!uri) return null;
      const photoId = (await upload(await uploadUrl({ ...session.auth, tripId }), uri, "image/jpeg")) as Id<"_storage">;
      return await checkIn({ ...session.auth, tripId, questId: quest._id, day: isoDay(), ...(here ?? {}), photoId });
    },
  });
  const extra = photo.data?.dailies.reduce((n, d) => n + d.xp, 0) ?? 0;
  const leave = (to?: string) => {
    setOpen(false);
    onClose();
    if (to) go(to);
  };
  return (
    <Modal visible={open} animationType={calm ? "none" : "fade"} statusBarTranslucent navigationBarTranslucent onRequestClose={() => leave()}>
      <StatusBar barStyle="dark-content" />
      <View style={{ flex: 1, backgroundColor: c.lime }}>
        <Canvas style={{ position: "absolute", width: screen.width, height: screen.height }} pointerEvents="none"><Fill><Shader source={rays} uniforms={uniforms} /></Fill></Canvas>
        <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 15, padding: 22, paddingTop: inset.top + 18, paddingBottom: inset.bottom + 20 }}>
          <Animated.View entering={calm ? undefined : ZoomIn.springify().damping(9)}><Pip pose={gained ? "cheer" : "wave"} size={190} /></Animated.View>
          <H1 size={34} style={{ textAlign: "center" }}>{gained ? (up ? `Level ${levelOf(before + gained).level}!` : "Quest done!") : "Already counted"}</H1>
          <T size={18} style={{ textAlign: "center" }}>{gained ? (verified ? `You really were at ${quest.stop.name}.` : `${quest.stop.name} is marked visited.`) : `Check in within 150 metres of ${quest.stop.name} to earn more.`}</T>
          {gained > 0 && (
            <View style={{ alignSelf: "stretch", gap: 12, padding: 18, borderRadius: 24, backgroundColor: c.ink }}>
              <View style={[s.row, { justifyContent: "center" }]} accessible accessibilityLabel={`${gained} XP`}><Toy name="coin" size={44} /><T w={800} size={36} color="#fff">+{shown} XP</T></View>
              <Bar value={now.progress} track="rgba(255,255,255,0.2)" fill={c.lime} />
              <T size={14} color="#fff" style={{ textAlign: "center" }}>Level {now.level}, {now.title}. {now.left} XP to the next.</T>
            </View>
          )}
          {streak > 1 && gained > 0 && <View style={s.row}><Toy name="flame" size={30} /><T w={700}>{streak} days in a row</T></View>}
          {(dailies.length > 0 || fresh.length > 0) && (
            <View style={[s.row, s.wrap, { justifyContent: "center" }]}>
              {dailies.map((d) => <Award key={d.id} toy={d.toy} small={`Daily challenge, ${d.xp} XP`} name={d.name} />)}
              {fresh.map((b) => <Animated.View key={b.id} entering={calm ? undefined : FadeInDown.delay(1100).springify()}><Award toy={b.toy} small="New badge" name={b.name} /></Animated.View>)}
            </View>
          )}
          <View style={{ alignSelf: "stretch", gap: 12, marginTop: 6 }}>
            <Btn tone="dark" label="Find another quest" onPress={() => leave(`/city/${encodeURIComponent(cityKey)}`)} />
            <Btn tone="white" icon={photo.data ? "check" : "camera"} disabled={photo.isPending} label={photo.isPending ? "Saving your photo" : photo.data ? `Photo saved${extra ? `, +${extra} XP` : ""}` : "Add a photo"} onPress={() => photo.mutate()} />
            <Err text={photo.isError ? reason(photo.error) : undefined} />
            <View style={{ alignItems: "center" }}><Link label="Open the quest log" color={c.ink} onPress={() => leave()} /></View>
          </View>
        </ScrollView>
        {gained > 0 && !calm && <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden" }}>{bits.map((i) => <Bit key={i} i={i} />)}</View>}
      </View>
    </Modal>
  );
}
