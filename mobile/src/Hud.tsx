import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { levelOf } from "../../shared/play";
import { go } from "./router";
import { useSession } from "./session";
import { c, s, shadow } from "./theme";
import { Btn, Ring, Round, T, useToast } from "./ui";
import { mapTools, setInset, useInset } from "./world/scene";

/** What floats along the top of the map. The camera keeps pins clear of it. */
export function Hud({ children }: { children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return <View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, top: inset.top + 8, gap: 10 }} onLayout={(e) => setInset({ top: e.nativeEvent.layout.height + inset.top + 8 })}>{children}</View>;
}
export function Level() {
  const session = useSession();
  if (!session.ready) return session.workos ? <Btn small tone="dark" label={session.busy ? "One moment" : "Sign in"} disabled={session.busy} onPress={session.signIn} /> : <View />;
  const { level, progress } = levelOf(session.points);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Level ${level}, ${session.points} XP. Open your passport`} onPress={() => go("/me")} style={[s.row, shadow, { gap: 9, height: 52, paddingLeft: 5, paddingRight: 16, borderRadius: 26, backgroundColor: c.ink }]}>
      <Ring value={progress} size={42} track="rgba(255,255,255,0.2)" fill={c.lime}><T w={700} color="#fff" allowFontScaling={false}>{level}</T></Ring>
      <T w={700} color="#fff" allowFontScaling={false}>{session.points} XP</T>
    </Pressable>
  );
}
export function MapButtons() {
  const toast = useToast();
  const inset = useInset();
  const [flat, setFlat] = useState(false);
  return (
    <View style={{ position: "absolute", right: 12, bottom: inset.bottom + 14, gap: 8 }}>
      <Round big icon="cube" label={flat ? "Show in 3D" : "Show from above"} onPress={() => setFlat(!(mapTools()?.tilt() ?? !flat))} />
      <Round big icon="target" label="Show where I am" onPress={async () => { if (!(await mapTools()?.findMe())) toast({ text: "I can't see where you are. Allow location in settings." }); }} />
    </View>
  );
}
