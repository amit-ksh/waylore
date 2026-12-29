import { useRef, useState, type ComponentRef } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import * as Sharing from "expo-sharing";
import { captureRef } from "react-native-view-shot";
import { datesText } from "../../../shared/play";
import { go } from "../router";
import { c, s } from "../theme";
import type { TabProps } from "../Trip";
import { Btn, H2, Logo, Photo, Pip, Quiet, Says, T, useToast } from "../ui";
import { useScene } from "../world/scene";
import { inOrder, mine, pinsKey, pinsOf, placeOf } from "./scene";

export default function Story({ data, tripId, frame, setSnap }: TabProps) {
  const toast = useToast();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const visited = data.quests.filter((q) => q.checkins.length);
  const pins = pinsOf(inOrder(data).filter(mine));
  useScene({ place: placeOf(data), pins }, [pinsKey(pins), data.city.lat]);
  const main = visited.filter((q) => q.type === "main").length;
  const xp = data.members.reduce((n, m) => n + m.points, 0);
  const photos = visited.flatMap((q) => (q.stop.photo ? [q.stop.photo] : []));
  const [lead, ...more] = photos.length ? photos : [data.city.photo];
  const numbers: [number, string][] = [[main, "main quests"], [visited.length - main, "side quests"], [xp, "XP"]];
  const share = async () => {
    setBusy(true);
    try {
      await Sharing.shareAsync(await captureRef(card as Parameters<typeof captureRef>[0], { format: "jpg", quality: 0.92, width: 1080, height: 1350 }), { mimeType: "image/jpeg", dialogTitle: data.trip.name });
    } catch {
      toast({ text: "The picture could not be made. Try again." });
    }
    setBusy(false);
  };
  if (!visited.length) return frame(<View style={{ gap: 14 }}><Says pose="sleep" text="Your story starts at the first check-in. I'll collect every place, with your crew's photos and a picture to share." /><Btn label="Go to the quest" onPress={() => { setSnap("peek"); go(`/trip/${tripId}?tab=quest`, true); }} /></View>);
  return frame(
    <View style={{ gap: 20 }}>
      <View ref={card} collapsable={false} style={{ aspectRatio: 4 / 5, padding: 14, borderRadius: 28, backgroundColor: c.lime, overflow: "hidden" }}>
        <View style={{ flex: 1, borderRadius: 20, overflow: "hidden", gap: 4, backgroundColor: c.ink }}>
          <Photo photo={lead} kind="chest" big style={{ flex: more.length ? 2.3 : 1 }} />
          {more.length > 0 && <View style={{ flex: 1, flexDirection: "row", gap: 4 }}>{more.slice(0, 3).map((p, i) => <Photo key={i} photo={p} style={{ flex: 1 }} />)}</View>}
        </View>
        <View style={{ position: "absolute", right: 12, bottom: 88 }}><Pip pose="cheer" size={118} /></View>
        <View style={{ paddingTop: 10, paddingRight: 120, minHeight: 66 }}><T w={800} size={27} numberOfLines={2} allowFontScaling={false}>{data.trip.name}</T><T w={600} size={14} allowFontScaling={false}>{data.trip.roam ? "Free roam" : datesText(data.trip.startDate, data.trip.endDate)}</T></View>
        <View style={[s.row, { backgroundColor: c.ink, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 16, marginTop: 8 }]}>{numbers.map(([n, label]) => <View key={label} style={{ flex: 1 }}><T w={800} size={24} color={c.lime} allowFontScaling={false}>{n}</T><T w={600} size={12} color="#fff" allowFontScaling={false}>{label}</T></View>)}</View>
        <View style={{ position: "absolute", left: 24, top: 22, backgroundColor: "rgba(255,255,255,0.9)", borderRadius: 14, paddingHorizontal: 10 }}><Logo /></View>
      </View>
      <Btn icon="share" label={busy ? "Making your picture" : "Share as a picture"} disabled={busy} onPress={share} />
      <H2>What you collected</H2>
      <View style={[s.row, s.wrap, { gap: 10 }]}>
        {visited.map((q) => {
          const own = q.checkins.find((x) => x.photo)?.photo;
          return (
            <View key={q._id} style={{ flexBasis: "47%", flexGrow: 1, gap: 6 }}>
              {own ? <Image source={{ uri: own }} style={{ height: 150, borderRadius: 22 }} contentFit="cover" accessibilityLabel={`Photo taken at ${q.stop.name}`} /> : <Photo photo={q.stop.photo} kind={q.stop.kind} style={{ height: 150, borderRadius: 22 }} />}
              <T w={700} size={15} numberOfLines={2}>{q.stop.name}</T><Quiet size={13}>{q.checkins.map((x) => x.name).join(", ")}</Quiet>
            </View>
          );
        })}
      </View>
    </View>,
  );
}
