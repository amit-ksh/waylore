import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { IconName } from "../../shared/icons";
import { useGuide } from "./Guide";
import { go } from "./router";
import { c, s, shadow } from "./theme";
import { pips } from "./toys";
import { Icon, T } from "./ui";

// The Map tab goes back to the city last looked at, as a map app should.
let lastCity = "";
export const rememberCity = (key: string) => (lastCity = key);

export function Dock({ page }: { page: string }) {
  const guide = useGuide();
  const inset = useSafeAreaInsets();
  const onMap = page === "" || page === "city";
  const tabs: [string, IconName, boolean, string][] = [
    ["Map", "globe", onMap, onMap || !lastCity ? "/" : `/city/${encodeURIComponent(lastCity)}`],
    ["Quests", "flag", page === "trips" || page === "trip" || page === "join", "/trips"],
    ["Passport", "passport", page === "me", "/me"],
  ];
  return (
    <View pointerEvents="box-none" style={[s.row, { position: "absolute", left: 0, right: 0, bottom: inset.bottom + 10, justifyContent: "center", gap: 8, elevation: 20, zIndex: 20 }]}>
      <View style={[s.row, shadow, { gap: 2, height: 64, padding: 6, borderRadius: 32, backgroundColor: c.ink }]}>
        {tabs.map(([label, icon, on, to]) => (
          <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => go(to)} style={[s.row, { height: 52, minWidth: 54, justifyContent: "center", gap: 8, paddingHorizontal: 15, borderRadius: 26, backgroundColor: on ? c.lime : "transparent" }]}>
            <Icon name={icon} color={on ? c.ink : "#cfd6c6"} />
            {on && <T w={700} allowFontScaling={false}>{label}</T>}
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Ask Pip" onPress={() => guide.open()} style={({ pressed }) => [shadow, { width: 64, height: 64, borderRadius: 32, backgroundColor: c.sun, transform: [{ scale: pressed ? 0.93 : 1 }] }]}>
        <View style={{ width: 64, height: 64, borderRadius: 32, overflow: "hidden" }}><Image source={pips[""]} style={{ position: "absolute", left: -13, top: 0, width: 92, height: 92 }} accessible={false} /></View>
      </Pressable>
    </View>
  );
}
