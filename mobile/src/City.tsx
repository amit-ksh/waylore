import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { metres } from "../../convex/lib/geo";
import { mixed } from "../../convex/lib/planner";
import { normalize } from "../../convex/lib/rules";
import { away, datesText, deed, isDone, kindName, reason, worthOf, type Kind } from "../../shared/play";
import { DatesSheet } from "./Calendar";
import CitySearch from "./CitySearch";
import { rememberCity } from "./Dock";
import { useGuideSubject } from "./Guide";
import { Hud, Level, MapButtons } from "./Hud";
import { dropCity, isSaved, saveCity, useKept, useOnline, useSavedCities } from "./offline";
import { Panel, type Snap } from "./Panel";
import { PlaceBody, PlaceHead } from "./Place";
import { go, useBack } from "./router";
import { useSession } from "./session";
import { c, s, shadow } from "./theme";
import { Done } from "./Today";
import { Bar, Btn, Err, H1, H2, Icon, Link, Photo, Pill, Quiet, Round, Says, Sheet, T, Tile, Toy, Xp, useToast } from "./ui";
import { useHere } from "./world/location";
import { useScene, type Pin } from "./world/scene";

type Place = Doc<"places">;
const filters: ["all" | Kind, string][] = [["all", "All"], ["sight", "See"], ["food", "Eat"], ["activity", "Do"], ["event", "Events"]];

export default function City({ name }: { name: string }) {
  const session = useSession();
  const toast = useToast();
  const here = useHere();
  const online = useOnline();
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<"all" | Kind>("all");
  const [openId, setOpenId] = useState<string>();
  const [focus, setFocus] = useState<string>();
  const [snap, setSnap] = useState<Snap>("peek");
  const [searching, setSearching] = useState(false);
  const [planning, setPlanning] = useState(false);
  const deck = useRef<FlatList<Place>>(null);

  const request = useMutation({ mutationFn: useConvexMutation(api.cities.request) });
  const { mutate } = request;
  useEffect(() => {
    if (online) mutate({ name });
  }, [name, mutate, online]);
  const cityKey = request.data ?? (request.isError || !online ? normalize(name) : undefined);
  const live = useQuery(convexQuery(api.cities.get, cityKey ? { key: cityKey } : "skip")).data;
  const anySaved = useSavedCities().length > 0;
  const data = useKept(cityKey && `city:${cityKey}`, live ?? undefined, isSaved(cityKey));
  const failed = (request.isError || !online) && !data;
  const city = data?.city;
  const loading = !failed && city?.status !== "ready" && city?.status !== "error";
  const title = city?.name ?? name.replace(/^\w/, (x) => x.toUpperCase());
  useEffect(() => {
    if (cityKey) rememberCity(cityKey);
  }, [cityKey]);

  const mine = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip"));
  const tripId = useKept(session.ready ? "trips" : undefined, mine.data, anySaved)?.find((t) => t.cityKey === cityKey)?._id;
  const liveTrip = useQuery(convexQuery(api.trips.get, tripId ? { ...session.auth, tripId } : "skip")).data;
  const trip = useKept(tripId && `trip:${tripId}`, liveTrip ?? undefined, isSaved(cityKey));

  const quests = new Map(trip?.quests.map((q) => [q.stop.externalId, q]));
  const visitTo = (p: Place) => quests.get(p.externalId)?.checkins.find((x) => x.yours);
  const doneBy = (p: Place) => Boolean(visitTo(p));
  const near = here && city?.lat !== undefined && metres(here, city) < 60_000 ? here : null;
  const gap = (p: Place) => (near ? metres(near, p) : Infinity);
  const dates = trip && `${trip.trip.startDate}/${trip.trip.endDate}`;
  // Events belong to dates, so they appear only for this trip's.
  const all = (data?.places ?? []).filter((p) => (p.kind === "event" ? dates && p.dates?.includes(dates) : true));
  const wanted = mixed(all.filter((p) => filter === "all" || p.kind === filter));
  const picks = wanted.slice(0, 12);
  const rest = near ? wanted.slice(12).sort((a, b) => gap(a) - gap(b)) : wanted.slice(12);
  const open = data?.places.find((p) => p._id === openId);
  const written = wanted.filter((p) => p.url).length;

  const pick = (id: string) => {
    setOpenId(id);
    setSnap("half");
  };
  const close = () => {
    setFocus(openId);
    setOpenId(undefined);
    setSnap("peek");
  };
  useBack(openId ? close : snap !== "peek" ? () => setSnap("peek") : null);
  const pins = wanted.flatMap((p, i): Pin[] => (p.lat === undefined || p.lng === undefined ? [] : [{ id: p._id, name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, photo: p.photo, taken: quests.has(p.externalId), done: doneBy(p), rank: (quests.has(p.externalId) ? 500 : 0) + (p.photo ? 200 : 0) + (p.url ? 100 : 0) - i }]));
  const selected = openId ?? focus;
  useScene({ place: city?.lat !== undefined && city.lng !== undefined ? { key: city.key, lat: city.lat, lng: city.lng, reach: city.reach } : null, pins, selected, onPick: pick }, [city?.lat, selected, pins.map((p) => `${p.id}${p.taken}${p.done}${Boolean(p.photo)}${p.lat}`).join()]);
  useGuideSubject(cityKey, title, Boolean(city?.researched), mixed(all.filter((p) => p.url && p.kind === "sight")).map((p) => p.name));

  const accept = useMutation({ mutationFn: useConvexMutation(api.trips.accept), onError: (e) => toast({ text: reason(e) }) });
  const heart = useMutation({ mutationFn: useConvexMutation(api.trips.heart) });
  const create = useMutation({ mutationFn: useConvexMutation(api.trips.create) });
  const redate = useMutation({ mutationFn: useConvexMutation(api.trips.setDates) });
  const start = async (p: Place, now: boolean) => {
    const known = quests.get(p.externalId);
    if (known && now) return go(`/trip/${tripId}?go=${known._id}`);
    if (!online) return toast({ text: "New quests need a connection. The ones in your quest log still work." });
    if (!session.ready) return session.signIn();
    const to = await accept.mutateAsync({ ...session.auth, cityKey: cityKey!, externalId: p.externalId }).catch(() => null);
    if (!to) return;
    if (now) go(`/trip/${to.tripId}?go=${to.questId}`);
    else toast({ text: `${p.name.length > 20 ? "Saved" : `${p.name} saved`}`, action: { label: "Quest log", run: () => go(`/trip/${to.tripId}`) } });
  };
  const roaming = trip?.trip.roam;
  const plan = async (startDate: string, endDate: string) => {
    try {
      const id = roaming ? tripId! : ((await create.mutateAsync({ ...session.auth, cityKey: cityKey!, startDate, endDate })) as Id<"trips">);
      if (roaming) await redate.mutateAsync({ ...session.auth, tripId: id, startDate, endDate });
      go(`/trip/${id}?tab=plan`);
    } catch (e) {
      toast({ text: reason(e) });
    }
    setPlanning(false);
  };
  const askDates = () => (session.ready ? setPlanning(true) : session.signIn());
  const hearts = open && trip ? trip.hearts.filter((h) => h.externalId === open.externalId) : undefined;
  const liked = hearts?.some((h) => h.yours);
  const openQuest = open && quests.get(open.externalId);
  const worth = open ? worthOf(openQuest?.type ?? "side", open) : 0;
  const cardW = Math.min(width * 0.8, 330);

  return (
    <>
      <MapButtons />
      <Hud>
        <View style={[s.row, { gap: 8 }]}>
          <View style={[s.row, s.grow, shadow, { gap: 6, height: 52, padding: 4, borderRadius: 26, backgroundColor: "#fff" }]}>
            <Round icon="globe" label="Back to the globe" onPress={() => go("/")} />
            <Pressable accessibilityRole="button" accessibilityLabel={`${title}. Search another city`} onPress={() => setSearching(true)} style={[s.row, s.grow, s.apart, { height: 44, paddingRight: 14 }]}><T w={700} size={18} numberOfLines={1} style={s.grow}>{title}</T><Icon name="search" /></Pressable>
          </View>
          <Level />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 8 }}>
          {filters.map(([key, label]) => (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: filter === key }} onPress={() => { setFilter(key); setFocus(undefined); setOpenId(undefined); deck.current?.scrollToOffset({ offset: 0, animated: false }); }} style={[s.row, shadow, { gap: 7, height: 44, paddingLeft: 9, paddingRight: 16, borderRadius: 22, elevation: 4, backgroundColor: filter === key ? c.ink : "#fff" }]}><Toy name={key === "all" ? "compass" : key} size={28} /><T w={600} size={15} color={filter === key ? "#fff" : c.ink}>{label}</T></Pressable>
          ))}
        </ScrollView>
      </Hud>

      {open ? (
        <Panel key="place" label={open.name} snap={snap} onSnap={setSnap} peek={158} scrollKey={open._id} head={<PlaceHead place={open} gap={gap(open)} onClose={close} main={openQuest?.type === "main"} />}>
          <PlaceBody place={open} readAt={open.searchedAt} canAsk={Boolean(city?.researched)}>
            {isDone(visitTo(open), open) ? (
              <Pill label="Quest done" icon="check" bg={c.mint} color={c.green} style={{ minHeight: 44 }} />
            ) : (
              <View style={s.row}>
                <Btn style={s.grow} label={visitTo(open) ? "Go for more" : openQuest ? "Carry on" : "Start quest"} disabled={accept.isPending} onPress={() => start(open, true)}><Xp n={worth - (visitTo(open)?.points ?? 0)} /></Btn>
                {openQuest ? hearts && <Btn tone="soft" icon="heart" label={String(hearts.length)} accessibilityLabel={`Heart ${open.name}, ${hearts.length}${liked ? ", yours included" : ""}`} onPress={() => heart.mutate({ ...session.auth, tripId: tripId!, externalId: open.externalId })} /> : <Btn tone="soft" icon="plus" label="Save" accessibilityLabel={`Save ${open.name} for later`} disabled={accept.isPending} onPress={() => start(open, false)} />}
              </View>
            )}
          </PlaceBody>
        </Panel>
      ) : (
        <Panel
          key="list"
          label={`Side quests in ${title}`}
          snap={snap}
          onSnap={setSnap}
          peek={failed || city?.status === "error" ? 246 : 212}
          head={
            <View style={[s.row, s.apart]}>
              <View style={s.grow} accessibilityLiveRegion="polite">
                <H1 size={23} numberOfLines={1}>{loading && !all.length ? "Scouting the city" : `${wanted.length} ${filter === "event" ? (wanted.length === 1 ? "event" : "events") : wanted.length === 1 ? "side quest" : "side quests"}`}</H1>
                <Quiet numberOfLines={1}>{loading ? (all.length ? "Pip is still reading" : "Finding what's around") : written ? `${written} that people write about` : city?.country}</Quiet>
              </View>
              {data && !failed && (trip && (!roaming || !online) ? <Btn small tone="dark" label="Open trip" onPress={() => go(`/trip/${tripId}`)} /> : online ? <Btn small tone="dark" label="Plan a trip" onPress={askDates} /> : null)}
            </View>
          }
        >
          <View style={{ gap: 20 }}>
            {(failed || city?.status === "error") && <Says pose="oops" text={!online ? "You're offline, and this city isn't saved on this phone." : failed ? reason(request.error) : city?.error}><Link label={failed && online ? "Try again" : "Search another city"} onPress={() => (failed && online ? mutate({ name }) : setSearching(true))} /></Says>}
            {loading && all.length === 0 && <Says pose="search" busy text="Give me a few seconds. I'm checking the map first, then what travellers write." />}
            {filter === "event" && !loading && wanted.length === 0 && <Says pose="think" text={trip && !roaming ? "Nothing on for your dates on the pages I read. New events often appear closer to the day." : "Events need dates. Plan a trip and I'll look for what's on."}>{(!trip || roaming) && <Link label="Pick dates" onPress={askDates} />}</Says>}
            {picks.length > 0 && (
              <FlatList
                ref={deck}
                horizontal
                data={picks}
                keyExtractor={(p) => p._id}
                showsHorizontalScrollIndicator={false}
                snapToInterval={cardW + 12}
                decelerationRate="fast"
                style={{ marginHorizontal: -18 }}
                contentContainerStyle={{ paddingHorizontal: 18, gap: 12 }}
                onMomentumScrollEnd={(e) => setFocus(picks[Math.min(picks.length - 1, Math.round(e.nativeEvent.contentOffset.x / (cardW + 12)))]?._id)}
                renderItem={({ item: p }) => (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}, ${kindName[p.kind]}${doneBy(p) ? ", done" : ""}`} onPress={() => pick(p._id)} style={{ width: cardW, height: 116, flexDirection: "row", borderRadius: 24, padding: 8, backgroundColor: focus === p._id ? c.lime : c.well }}>
                    <Photo photo={p.photo} kind={p.kind} style={{ width: 106, borderRadius: 18 }} />
                    <View style={{ flex: 1, justifyContent: "center", gap: 5, paddingHorizontal: 12 }}>
                      <T w={700} size={17} numberOfLines={2} style={{ lineHeight: 20 }}>{p.name}</T>
                      <Quiet numberOfLines={1}>{Number.isFinite(gap(p)) ? `${kindName[p.kind]}, ${away(gap(p))}` : deed[p.kind]}</Quiet>
                      {doneBy(p) ? <View style={[s.row, { gap: 5 }]}><Icon name="check" size={17} color={c.green} /><T w={700} size={14} color={c.green}>Done</T></View> : <Xp n={worthOf(quests.get(p.externalId)?.type ?? "side", p)} />}
                    </View>
                  </Pressable>
                )}
              />
            )}
            {city?.status === "ready" && city.error ? <Err text={city.error} /> : null}
            {city?.status === "ready" && !city.researched && !city.error && <View style={s.card}><T size={14}>These come from the map. Pip reads the web for two cities for now, and {title} is not one of them.</T></View>}
            {city?.status === "ready" && filter === "all" && <SaveCard data={data!} online={online} />}
            {rest.length > 0 && (
              <View style={{ gap: 12 }}>
                <H2>{near ? "Closest to you" : "More to find"}</H2>
                {rest.map((p) => (
                  <Pressable key={p._id} accessibilityRole="button" accessibilityLabel={`${p.name}, ${kindName[p.kind]}${doneBy(p) ? ", done" : ""}`} onPress={() => pick(p._id)} style={[s.row, { gap: 12, minHeight: 52 }]}>
                    <Tile kind={p.kind} photo={p.photo} />
                    <View style={s.grow}><T w={700} numberOfLines={1}>{p.name}</T><Quiet>{Number.isFinite(gap(p)) ? `${away(gap(p))} away` : kindName[p.kind]}</Quiet></View>
                    {doneBy(p) ? <Done /> : <Xp n={40} />}
                  </Pressable>
                ))}
              </View>
            )}
            {trip && !roaming && filter === "event" && wanted.length > 0 && <Quiet>For your dates, {datesText(trip.trip.startDate, trip.trip.endDate)}.</Quiet>}
          </View>
        </Panel>
      )}
      <DatesSheet city={city ? { key: city.key, name: city.name } : undefined} open={planning} onClose={() => setPlanning(false)} action="Plan this trip" busy={create.isPending || redate.isPending} onPick={plan} />
      <Sheet open={searching} onClose={() => setSearching(false)} title="Where to next?"><CitySearch autoFocus onDone={() => setSearching(false)} /></Sheet>
    </>
  );
}

function SaveCard({ data, online }: { data: { city: Doc<"cities">; places: Place[] }; online: boolean }) {
  const toast = useToast();
  const [share, setShare] = useState<number | null>(null);
  const saved = isSaved(data.city.key);
  if (!online && !saved) return null;
  const save = async () => {
    setShare(0);
    try {
      await saveCity(data, setShare);
      toast({ text: `${data.city.name} works without a signal now` });
    } catch (e) {
      toast({ text: reason(e) });
    }
    setShare(null);
  };
  return (
    <View style={[s.card, s.row, { gap: 14 }]}>
      <Toy name="suitcase" size={48} />
      <View style={[s.grow, { gap: 5 }]}>
        <T w={700} size={17}>{saved ? "Saved on this phone" : "Take it offline"}</T>
        {share === null ? <Quiet>{saved ? "Map, places and your quests open without a signal." : "For when there is no signal."}</Quiet> : <Bar value={share} />}
      </View>
      {saved ? <Link label="Remove" onPress={() => dropCity(data.city.key)} /> : <Btn small icon="save" label="Save" accessibilityLabel={`Save ${data.city.name} for offline`} disabled={share !== null} onPress={save} />}
    </View>
  );
}
