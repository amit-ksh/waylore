import { Fragment, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../../convex/_generated/api";
import { dayText, money, reason } from "../../../shared/play";
import { go } from "../router";
import { useSession } from "../session";
import { c, s } from "../theme";
import type { TabProps, TripData } from "../Trip";
import { Btn, Err, Face, H2, Icon, Link, Photo, Pill, Quiet, Round, Says, T, Tile, useToast, type Picture } from "../ui";
import { useDay } from "../world/route";
import { useScene, type Pin } from "../world/scene";
import { inOrder, pinsKey, pinsOf, placeOf } from "./scene";
import { Travel, spots } from "./Travel";
import Wishes from "./Wishes";

export default function Plan(props: TabProps) {
  const { status, building, roam } = props.data.trip;
  if (roam) return <Roaming {...props} />;
  if (building) return <Building {...props} />;
  return status === "planning" ? <Prepare {...props} /> : <Vote {...props} />;
}
function useTripScene(data: TripData) {
  const pins = pinsOf(inOrder(data));
  useScene({ place: placeOf(data), pins }, [pinsKey(pins), data.city.lat]);
}
function Roaming({ data, frame, pickDates }: TabProps) {
  useTripScene(data);
  return frame(<View style={{ gap: 14 }}><Says pose="think" text="You're roaming free. Give me your dates and I'll build full days around what you've saved." />{data.me.role === "organiser" && <Btn label="Pick dates" onPress={pickDates} />}</View>);
}
function Building({ data, frame }: TabProps) {
  useTripScene(data);
  return frame(<Says pose="search" busy><T w={700}>Building three plans</T><T>Balancing everyone's wishes, budgets and the walk between stops.</T></Says>);
}

function Prepare({ data, tripId, invite, frame }: TabProps) {
  const session = useSession();
  const toast = useToast();
  const [wishing, setWishing] = useState(false);
  const generate = useMutation({ mutationFn: useConvexMutation(api.planning.generate) });
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest), onError: (e) => toast({ text: reason(e) }) });
  const waiting = data.members.filter((m) => !m.answered);
  const organiser = data.me.role === "organiser";
  const alone = data.members.length === 1;
  const { mine } = data;
  useTripScene(data);
  return (
    <>
      {frame(
        <View style={{ gap: 22 }}>
          {mine ? (
            <View style={[s.card, { gap: 12 }]}>
              <View style={[s.row, s.apart]}><H2>Your wishes</H2><Link label="Change" onPress={() => setWishing(true)} /></View>
              <View style={[s.row, s.wrap, { gap: 7 }]}>
                {mine.interests.map((i) => <Pill key={i} label={i} bg={c.lime} />)}
                <Pill bg="#fff" label={mine.pace === "easy" ? "Easy days" : "Full days"} />
                {mine.foodNeeds ? <Pill bg="#fff" label={mine.foodNeeds} /> : null}
                <Pill bg="#fff" icon="lock" label={mine.dailyLimit ? `${money(mine.dailyLimit, data.city.currency)} a day, only you see this` : "No budget set"} />
              </View>
            </View>
          ) : (
            <View style={[s.card, { gap: 12, backgroundColor: c.lime }]}><H2>What do you want from this trip?</H2><T>Say it or tap it. Your budget stays private.</T><Btn tone="dark" icon="mic" label="Add your wishes" onPress={() => setWishing(true)} /></View>
          )}
          <View style={{ gap: 12 }}>
            <Quiet size={15}>{alone ? (mine ? "I'll build three ways to spend your days. Invite people first if they should have a say." : "Wishes make the plans fit you. Without them you get the best known places.") : organiser ? (waiting.length ? `Waiting for ${waiting.map((m) => (m.you ? "you" : m.name)).join(", ")}. You can go ahead anyway.` : "Everyone is ready. Time to turn the wishes into plans.") : "The organiser makes the plans, then everyone votes."}</Quiet>
            {organiser && <Btn tone={mine ? "lime" : "soft"} label="Make plans" disabled={generate.isPending} onPress={() => generate.mutate({ ...session.auth, tripId })} />}
            <Err text={generate.isError ? reason(generate.error) : data.trip.planError} />
          </View>
          <View style={{ gap: 12 }}>
            <View style={[s.row, s.apart]}><H2>Crew</H2><Link label="Invite" onPress={invite} /></View>
            {data.members.map((m, i) => (
              <View key={m.id} style={[s.row, { gap: 12 }]}><Face name={m.name} i={i} /><View style={s.grow}><T w={700}>{m.name}{m.you ? " (you)" : ""}</T><Quiet>{m.role === "organiser" ? "Organiser" : "Friend"}</Quiet></View><Pill label={m.answered ? "Ready" : "Thinking"} bg={m.answered ? c.mint : c.well} color={m.answered ? c.green : c.ink} style={{ alignSelf: "center" }} /></View>
            ))}
          </View>
          <View style={{ gap: 12 }}>
            <View style={[s.row, s.apart]}><H2>Places you picked</H2><Link label="Add places" onPress={() => go(`/city/${encodeURIComponent(data.trip.cityKey)}`)} /></View>
            {data.quests.length ? data.quests.map((q) => <View key={q._id} style={[s.row, { gap: 12 }]}><Tile kind={q.stop.kind} photo={q.stop.photo} /><T w={700} style={s.grow}>{q.stop.name}</T><Round icon="close" label={`Remove ${q.stop.name}`} onPress={() => remove.mutate({ ...session.auth, tripId, questId: q._id })} /></View>) : <Quiet size={15}>None yet. That's fine: the plans will suggest some.</Quiet>}
          </View>
        </View>,
      )}
      <Wishes open={wishing} onClose={() => setWishing(false)} data={data} tripId={tripId} />
    </>
  );
}

function Vote({ data, tripId, frame, setSnap }: TabProps) {
  const session = useSession();
  const { width } = useWindowDimensions();
  const [at, setAt] = useState(0);
  const vote = useMutation({ mutationFn: useConvexMutation(api.planning.vote) });
  const choose = useMutation({ mutationFn: useConvexMutation(api.planning.choose), onSuccess: () => { setSnap("peek"); go(`/trip/${tripId}?tab=quest`, true); } });
  const reopen = useMutation({ mutationFn: useConvexMutation(api.planning.reopen) });
  const organiser = data.me.role === "organiser";
  const voting = data.trip.status === "voting";
  const alone = data.members.length === 1;
  const voted = data.plans.reduce((n, p) => n + p.votes, 0);
  const top = Math.max(1, ...data.plans.map((p) => p.votes));
  const error = vote.error ?? choose.error ?? reopen.error;
  // The plan being looked at is drawn on the map.
  const shown = data.plans[Math.min(at, data.plans.length - 1)];
  const pins = (shown?.stops ?? []).flatMap(({ stop }, i): Pin[] => (stop.lat === undefined || stop.lng === undefined ? [] : [{ id: `${shown!._id}${stop.externalId}`, lat: stop.lat, lng: stop.lng, name: stop.name, kind: stop.kind, photo: stop.photo, number: i + 1, rank: 100 - i }]));
  const { data: route } = useDay(shown ? spots(shown.stops.filter((x) => x.day === shown.stops[0]?.day).map((x) => x.stop)) : null);
  useScene({ place: placeOf(data) ?? (pins[0] ? { key: data.trip.cityKey, lat: pins[0].lat, lng: pins[0].lng } : null), pins, line: route?.line }, [pinsKey(pins), route, data.city.lat]);
  const cardW = Math.min(width * 0.84, 340);
  return frame(
    <View style={{ gap: 16 }}>
      <View style={[s.row, s.apart]}>
        <View style={s.grow}><H2>{voting ? "Which one?" : "The plan is set"}</H2><Quiet>{!voting ? "Your quest has started. Change any day from the Quest tab." : alone ? "Choose one to start from. You can change any day afterwards." : `${voted} of ${data.members.length} voted`}</Quiet></View>
        {organiser && <Btn small tone="soft" label="Plan again" onPress={() => reopen.mutate({ ...session.auth, tripId })} />}
      </View>
      <Err text={error ? reason(error) : undefined} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 12} decelerationRate="fast" style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 12, alignItems: "flex-start" }} onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / (cardW + 12)))}>
        {data.plans.map((plan) => (
          <View key={plan._id} style={{ width: cardW, gap: 13, padding: 8, paddingBottom: 16, borderRadius: 24, borderWidth: 3, borderColor: plan === shown ? c.ink : c.well, backgroundColor: c.well }}>
            <Collage plan={plan} city={data.city.photo} />
            <View style={{ paddingHorizontal: 8, gap: 3 }}>
              <View style={[s.row, s.apart]}><T w={700} size={20} style={s.grow}>{alone && plan.title === "Crew favourites" ? "Best match" : plan.title}</T>{!alone && <Pill label={`${plan.votes} ${plan.votes === 1 ? "vote" : "votes"}`} bg={plan.votes === top ? c.lime : "#fff"} />}</View>
              <Quiet>{plan.estCost !== undefined ? `About ${money(plan.estCost, plan.currency)} a day each, an AI estimate` : "No cost estimate"}</Quiet>
            </View>
            {voting && (
              <View style={[s.row, { paddingHorizontal: 8 }]}>
                {!alone && <Btn small style={s.grow} tone={plan.yours ? "white" : "lime"} icon={plan.yours ? "check" : undefined} label={plan.yours ? "Your vote" : "Vote"} onPress={() => vote.mutate({ ...session.auth, tripId, planId: plan._id })} />}
                {organiser && <Btn small style={s.grow} tone={alone ? "lime" : "dark"} label={alone ? "Choose this plan" : "Lock in"} disabled={choose.isPending} onPress={() => choose.mutate({ ...session.auth, tripId, planId: plan._id })} />}
              </View>
            )}
            {[...new Set(plan.stops.map((x) => x.day))].map((d) => (
              <Travel key={d} indent={16} stops={plan.stops.filter((x) => x.day === d).map((x) => x.stop)} show={plan === shown}>
                {(leg, total) => (
                  <View style={{ paddingHorizontal: 8, gap: 6 }}>
                    <View style={[s.row, s.apart]}><T w={700} size={14} color={c.ink2}>{dayText(data.trip.startDate, d)}</T><Quiet>{total}</Quiet></View>
                    {plan.stops.filter((x) => x.day === d).map(({ stop }) => <Fragment key={stop.externalId}><View style={s.row}><Tile kind={stop.kind} photo={stop.photo} size={36} /><T w={600} style={s.grow}>{stop.name}</T></View>{leg(stop.externalId)}</Fragment>)}
                  </View>
                )}
              </Travel>
            ))}
            {plan.reasons.length > 0 && <View style={{ paddingHorizontal: 8, gap: 4 }}>{plan.reasons.map((r) => <View key={r} style={[s.row, { gap: 6, alignItems: "flex-start" }]}><Icon name="check" size={17} color={c.ink2} /><Quiet style={s.grow}>{r}</Quiet></View>)}</View>}
          </View>
        ))}
      </ScrollView>
      {data.foodNeeds.length > 0 && <View style={s.card}><T size={14}><T w={700} size={14}>Food needs in your crew:</T> {data.foodNeeds.join("; ")}. Plans cannot check menus, so ask before you order.</T></View>}
      {data.trip.planError ? <View style={s.card}><T size={14}>{data.trip.planError}</T></View> : null}
    </View>,
  );
}
function Collage({ plan, city }: { plan: TripData["plans"][number]; city: Picture }) {
  const own = plan.stops.flatMap((x) => (x.stop.photo ? [x.stop.photo] : [])).slice(0, 3);
  const [a, b, d] = own.length ? own : [city];
  return (
    <View style={{ height: 104, borderRadius: 18, overflow: "hidden", flexDirection: "row", gap: 4, backgroundColor: c.lime }}>
      <Photo photo={a} kind="flag" style={{ flex: 2 }} />
      {b && <View style={{ flex: 1, gap: 4 }}><Photo photo={b} style={{ flex: 1 }} />{d && <Photo photo={d} style={{ flex: 1 }} />}</View>}
    </View>
  );
}
