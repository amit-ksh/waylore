import { useState } from "react";
import { View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { useConvexAction, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { reason } from "../../../shared/play";
import { TalkButton } from "../Guide";
import { upload, useRecorder } from "../media";
import { useSession } from "../session";
import { c, s } from "../theme";
import type { TripData } from "../Trip";
import { Btn, Choice, Err, Field, Icon, Quiet, Round, Segments, Sheet, T } from "../ui";

const common = ["gardens", "street food", "history", "temples", "museums", "nature", "shopping", "art"];

export default function Wishes({ open, onClose, data, tripId }: { open: boolean; onClose: () => void; data: TripData; tripId: Id<"trips"> }) {
  const session = useSession();
  const [interests, setInterests] = useState<string[]>(data.mine?.interests ?? []);
  const [pace, setPace] = useState<"easy" | "full">(data.mine?.pace ?? "easy");
  const [food, setFood] = useState(data.mine?.foodNeeds ?? "");
  const [limit, setLimit] = useState(data.mine?.dailyLimit?.toString() ?? "");
  const [own, setOwn] = useState("");
  const save = useMutation({ mutationFn: useConvexMutation(api.planning.savePreferences), onSuccess: onClose });
  const getUrl = useConvexMutation(api.voice.uploadUrl);
  const understand = useConvexAction(api.voice.preferences);
  const speak = useMutation({
    mutationFn: async (uri: string) => await understand({ ...session.auth, storageId: (await upload(await getUrl(session.auth), uri, "audio/mp4")) as Id<"_storage"> }),
    onSuccess: (heard) => {
      setInterests((now) => [...new Set([...now, ...heard.interests.map((i) => i.toLowerCase())])].slice(0, 8));
      setPace(heard.pace);
      if (heard.foodNeeds) setFood(heard.foodNeeds);
    },
  });
  const mic = useRecorder((uri) => speak.mutate(uri));
  const toggle = (i: string) => setInterests((now) => (now.includes(i) ? now.filter((x) => x !== i) : [...now, i].slice(0, 8)));
  const add = () => {
    if (own.trim()) toggle(own.trim().toLowerCase());
    setOwn("");
  };
  return (
    <Sheet open={open} onClose={onClose} title="Your wishes" footer={<Btn label="Save my wishes" disabled={save.isPending} onPress={() => save.mutate({ ...session.auth, tripId, interests, pace, foodNeeds: food, dailyLimit: Number(limit) > 0 ? Number(limit) : undefined })} />}>
      <View style={{ gap: 10 }}>
        <TalkButton live={mic.recording} busy={speak.isPending} label={mic.recording ? "Stop recording" : "Start recording"} onPress={mic.toggle} />
        <T style={{ textAlign: "center" }} accessibilityLiveRegion="polite">{mic.recording ? "Listening. Tap when you are done." : speak.isPending ? "Working out what you said" : "Tap and describe your ideal day"}</T>
      </View>
      {speak.data && <View style={{ gap: 8, padding: 16, borderRadius: 24, backgroundColor: c.sand }}><T w={700} size={14}>We heard</T><T>“{speak.data.heard}”</T><T size={14}>Check the choices below, then save.</T></View>}
      <Err text={mic.error || (speak.isError ? reason(speak.error) : undefined)} />
      <View style={{ gap: 10 }}>
        <T w={700}>What do you love?</T>
        <View style={[s.row, s.wrap, { gap: 8 }]}>{[...new Set([...common, ...interests])].map((i) => <Choice key={i} label={i} on={interests.includes(i)} onPress={() => toggle(i)} />)}</View>
        <Field label="Something else you love" placeholder="Something else" value={own} maxLength={40} onChangeText={setOwn} onSubmitEditing={add} returnKeyType="done" right={<Round icon="plus" label="Add" style={{ backgroundColor: c.lime }} disabled={!own.trim()} onPress={add} />} />
      </View>
      <View style={{ gap: 10 }}><T w={700}>How busy?</T><Segments options={[["easy", "3 stops a day"], ["full", "5 stops a day"]] as const} value={pace} onPick={setPace} /></View>
      <View style={{ gap: 10 }}><T w={700}>Food needs</T><Field label="Food needs" value={food} maxLength={120} placeholder="Vegetarian, no nuts" onChangeText={setFood} /></View>
      <View style={{ gap: 10 }}>
        <View style={[s.row, { gap: 6 }]}><Icon name="lock" size={18} /><T w={700}>Daily budget{data.city.currency ? ` in ${data.city.currency}` : ""}, only you see it</T></View>
        <Field label="Daily budget" value={limit} onChangeText={(x) => setLimit(x.replace(/\D/g, ""))} keyboardType="number-pad" placeholder="Optional" />
        <Quiet>Nobody sees your number. Plan prices can hint at the lowest one, especially with two people.</Quiet>
      </View>
      <Err text={save.isError ? reason(save.error) : undefined} />
    </Sheet>
  );
}
