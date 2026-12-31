import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { metres } from "../convex/lib/geo";
import { mixed } from "../convex/lib/planner";
import { normalize } from "../convex/lib/rules";
import { DatesSheet } from "./Calendar";
import CitySearch from "./CitySearch";
import { rememberCity } from "./Dock";
import { useGuideSubject } from "./Guide";
import { Hud, Level, MapButtons } from "./Hud";
import { away, datesText, go, isDone, nearestCard, reason, worthOf } from "./lib";
import { Panel, type Snap } from "./Panel";
import { PlaceBody, PlaceHead } from "./Place";
import { dropCity, isSaved, saveCity, useKept, useOnline, useSavedCities } from "./offline";
import { useSession } from "./session";
import { Icon, Photo, Says, Sheet, Tile, Toy, Xp, deed, kindName, useToast, type Kind } from "./ui";
import { useHere } from "./world/location";
import { useScene, type Pin } from "./world/scene";

type Place = Doc<"places">;
const filters: ["all" | Kind, string][] = [["all", "All"], ["sight", "See"], ["food", "Eat"], ["activity", "Do"], ["event", "Events"]];

export default function City({ name }: { name: string }) {
  const session = useSession();
  const toast = useToast();
  const here = useHere();
  const [filter, setFilter] = useState<"all" | Kind>("all");
  const [openId, setOpenId] = useState<string>();
  const [focus, setFocus] = useState<string>();
  const [snap, setSnap] = useState<Snap>("peek");
  const [searching, setSearching] = useState(false);
  const [planning, setPlanning] = useState(false);
  const deck = useRef<HTMLUListElement>(null);
  const online = useOnline();

  const request = useMutation({ mutationFn: useConvexMutation(api.cities.request) });
  const { mutate } = request;
  useEffect(() => mutate({ name }), [name, mutate]);
  // If starting a search fails (say the daily limit), a city already stored still shows.
  const cityKey = request.data ?? (request.isError || !online ? normalize(name) : undefined);
  const live = useQuery(convexQuery(api.cities.get, cityKey ? { key: cityKey } : "skip")).data;
  const anySaved = useSavedCities().length > 0;
  const data = useKept(cityKey && `city:${cityKey}`, live ?? undefined, isSaved(cityKey));
  const failed = (request.isError || !online) && !data;
  const city = data?.city;
  const loading = !failed && city?.status !== "ready" && city?.status !== "error";
  const title = city?.name ?? name;
  useEffect(() => {
    if (cityKey) rememberCity(cityKey);
  }, [cityKey]);

  const mine = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip"));
  const tripId = useKept(session.ready ? "trips" : undefined, mine.data, anySaved)?.find((t) => t.cityKey === cityKey)?._id;
  const liveTrip = useQuery(convexQuery(api.trips.get, tripId ? { ...session.auth, tripId } : "skip")).data;
  // A saved city takes its trip along.
  const trip = useKept(tripId && `trip:${tripId}`, liveTrip ?? undefined, isSaved(cityKey));

  const quests = new Map(trip?.quests.map((q) => [q.stop.externalId, q]));
  const visitTo = (p: Place) => quests.get(p.externalId)?.checkins.find((c) => c.yours);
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
  const pins = wanted.flatMap((p, i): Pin[] =>
    p.lat === undefined || p.lng === undefined ? [] : [{ id: p._id, name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, photo: p.photo, taken: quests.has(p.externalId), done: doneBy(p), rank: (quests.has(p.externalId) ? 500 : 0) + (p.photo ? 200 : 0) + (p.url ? 100 : 0) - i }],
  );
  const selected = openId ?? focus;
  useScene(
    { place: city?.lat !== undefined && city.lng !== undefined ? { key: city.key, lat: city.lat, lng: city.lng, reach: city.reach } : null, pins, selected, onPick: pick },
    [city?.lat, selected, pins.map((p) => `${p.id}${p.taken}${p.done}${Boolean(p.photo)}${p.lat}`).join()],
  );
  useGuideSubject(cityKey, title, Boolean(city?.researched), mixed(all.filter((p) => p.url && p.kind === "sight")).map((p) => p.name));

  // Swiping the cards moves the map to each one.
  const settle = useRef(0);
  const swiped = () => {
    clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const i = nearestCard(deck.current);
      if (i !== undefined) setFocus((deck.current!.children[i] as HTMLElement).dataset.id);
    }, 140);
  };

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
    else toast({ text: `${p.name.length > 22 ? "Saved" : `${p.name} saved`}`, action: { label: "Quest log", run: () => go(`/trip/${to.tripId}`) } });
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

  return (
    <>
      <Hud>
        <div className="row">
          <div className="citybar">
            <button className="round soft" aria-label="Back to the globe" onClick={() => go("/")}><Icon name="globe" /></button>
            <button className="name" onClick={() => setSearching(true)} aria-label={`${title}. Search another city`}><span className="clip" style={{ textTransform: city ? undefined : "capitalize" }}>{title}</span><Icon name="search" /></button>
          </div>
          <Level />
        </div>
        <div className="kinds" role="group" aria-label="Show">
          {filters.map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setFocus(undefined); setOpenId(undefined); deck.current?.scrollTo(0, 0); }}>
              <Toy name={key === "all" ? "compass" : key} size={28} /> {label}
            </button>
          ))}
        </div>
      </Hud>
      <MapButtons />

      {open ? (
        <Panel key="place" label={open.name} snap={snap} onSnap={setSnap} peek={172} scrollKey={open._id} head={<PlaceHead place={open} gap={gap(open)} onClose={close} main={openQuest?.type === "main"} />}>
          <PlaceBody place={open} readAt={open.searchedAt} canAsk={Boolean(city?.researched)}>
            {isDone(visitTo(open), open) ? (
              <p className="pill mint" style={{ justifySelf: "start", minHeight: 44, fontSize: 16 }}><Icon name="check" /> Quest done</p>
            ) : (
              <div className="row">
                <button className="btn grow" disabled={accept.isPending} onClick={() => start(open, true)}>{visitTo(open) ? "Go there for more" : openQuest ? "Carry on" : "Start quest"} <Xp n={worth - (visitTo(open)?.points ?? 0)} /></button>
                {openQuest ? (
                  hearts && <button className="btn soft" style={{ padding: "0 18px", color: liked ? "var(--red)" : undefined }} aria-pressed={liked} aria-label={`Heart ${open.name}, ${hearts.length}`} onClick={() => heart.mutate({ ...session.auth, tripId: tripId!, externalId: open.externalId })}><Icon name="heart" full={liked} /> {hearts.length}</button>
                ) : (
                  <button className="btn soft" style={{ padding: "0 17px" }} aria-label={`Save ${open.name} for later`} disabled={accept.isPending} onClick={() => start(open, false)}><Icon name="plus" /></button>
                )}
              </div>
            )}
          </PlaceBody>
        </Panel>
      ) : (
        <Panel
          key="list"
          label={`Side quests in ${title}`}
          snap={snap}
          onSnap={setSnap}
          peek={failed || city?.status === "error" ? 260 : 222}
          head={
            <div className="row apart">
              <div className="grow" aria-live="polite">
                <h1 className="clip" style={{ fontSize: 23 }}>{loading && !all.length ? "Scouting the city" : `${wanted.length} ${filter === "event" ? (wanted.length === 1 ? "event" : "events") : wanted.length === 1 ? "side quest" : "side quests"}`}</h1>
                <p className="small quiet clip">{loading ? (all.length ? "Pip is still reading what people recommend" : "Finding what's around") : written ? `${written} that people write about` : city?.country}</p>
              </div>
              {data && !failed && (trip && (!roaming || !online) ? <button className="btn small dark" onClick={() => go(`/trip/${tripId}`)}>Open trip</button> : online && <button className="btn small dark" onClick={askDates}>Plan a trip</button>)}
            </div>
          }
        >
          <div className="stack" style={{ gap: 20 }}>
            {(failed || city?.status === "error") && (
              <Says pose="oops">
                <p>{!online ? "You're offline, and this city isn't saved on this device." : failed ? reason(request.error) : city?.error}</p>
                <button className="link" onClick={() => (failed ? mutate({ name }) : setSearching(true))}>{failed ? "Try again" : "Search another city"}</button>
              </Says>
            )}
            {loading && all.length === 0 && <Says pose="search" busy>Give me a few seconds. I'm checking the map first, then what travellers write.</Says>}
            {filter === "event" && !loading && wanted.length === 0 && (
              <Says pose="think">
                <p>{trip && !roaming ? "Nothing on for your dates on the pages I read. New events often appear closer to the day." : "Events need dates. Plan a trip and I'll look for what's on."}</p>
                {(!trip || roaming) && <button className="link" onClick={askDates}>Pick dates</button>}
              </Says>
            )}
            {picks.length > 0 && (
              <ul className="deck" ref={deck} onScroll={swiped} aria-label="Top picks">
                {picks.map((p, i) => (
                  <li key={p._id} data-id={p._id}>
                    <div className={`quest ${focus === p._id ? "on" : ""}`}>
                      <span className="pic"><Photo photo={p.photo} kind={p.kind} eager={i < 3} /></span>
                      <button className="open" onClick={() => pick(p._id)}>
                        <h2>{p.name}</h2>
                        <span className="small quiet clip">{Number.isFinite(gap(p)) ? `${kindName[p.kind]}, ${away(gap(p))}` : deed[p.kind]}</span>
                        {doneBy(p) ? <span className="xp" style={{ color: "var(--green)" }}><Icon name="check" /> Done</span> : <Xp n={worthOf(quests.get(p.externalId)?.type ?? "side", p)} />}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {city?.status === "ready" && city.error && <p className="error">{city.error}</p>}
            {city?.status === "ready" && !city.researched && !city.error && <p className="card small">These come from the map. Pip reads the web for two cities for now, and {title} is not one of them.</p>}
            {city?.status === "ready" && filter === "all" && <SaveCard data={data!} online={online} />}
            {rest.length > 0 && (
              <section>
                <div className="section-head"><h2>{near ? "Closest to you" : "More to find"}</h2></div>
                <ul className="rows">
                  {rest.map((p) => (
                    <li key={p._id}>
                      <button className="open" onClick={() => pick(p._id)}>
                        <Tile kind={p.kind} photo={p.photo} />
                        <span className="grow"><h3 className="clip">{p.name}</h3><span className="small quiet">{Number.isFinite(gap(p)) ? `${away(gap(p))} away` : kindName[p.kind]}</span></span>
                        {doneBy(p) ? <span className="num done"><Icon name="check" /></span> : <Xp n={40} />}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {trip && !roaming && filter === "event" && wanted.length > 0 && <p className="small quiet">For your dates, {datesText(trip.trip.startDate, trip.trip.endDate)}.</p>}
          </div>
        </Panel>
      )}

      <DatesSheet city={city ? { key: city.key, name: city.name } : undefined} open={planning} onClose={() => setPlanning(false)} action="Plan this trip" busy={create.isPending || redate.isPending} onPick={plan} />
      <Sheet open={searching} onClose={() => setSearching(false)} title="Where to next?">
        <CitySearch autoFocus onDone={() => setSearching(false)} />
      </Sheet>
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
    <section className="card row" style={{ gap: 14 }}>
      <Toy name="suitcase" size={48} />
      <div className="grow stack" style={{ gap: 5 }}>
        <h2 style={{ fontSize: 17 }}>{saved ? "Saved on this device" : "Take it offline"}</h2>
        {share === null ? (
          <p className="small quiet">{saved ? "Map, places and your quests open without a signal." : "Save the map, places and photos for when there is no signal."}</p>
        ) : (
          <div className="bar" role="progressbar" aria-label="Saving" aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${share * 100}%` }} /></div>
        )}
      </div>
      {saved ? <button className="link" onClick={() => dropCity(data.city.key)}>Remove</button> : <button className="btn small" disabled={share !== null} onClick={save}><Icon name="save" /> Save</button>}
    </section>
  );
}
