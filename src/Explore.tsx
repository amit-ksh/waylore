import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { motion } from "motion/react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { mixed } from "../convex/lib/planner";
import { normalize } from "../convex/lib/rules";
import { DatesSheet } from "./Calendar";
import CitySearch from "./CitySearch";
import { useGuide, useGuideSubject } from "./Guide";
import { datesText, go, reason, siteOf } from "./lib";
import { useSession } from "./session";
import { Credit, Icon, Photo, Round, Sheet, Tile, kindName, useToast, type Kind } from "./ui";

type Place = Doc<"places">;
const filters: ["all" | Kind, string][] = [["all", "All"], ["sight", "Sights"], ["food", "Food"], ["activity", "Activities"], ["event", "Events"]];

export default function Explore({ city }: { city: string }) {
  return city ? <City name={city} /> : <Search />;
}

function Search() {
  const { data: cities } = useQuery(convexQuery(api.cities.recent, {}));
  return (
    <main className="page stack wide" style={{ paddingTop: 24 }}>
      <div className="stack" style={{ gap: 18, maxWidth: 560 }}>
        <h1>Which city?</h1>
        <CitySearch autoFocus />
      </div>
      {Boolean(cities?.length) && (
        <section>
          <div className="section-head"><h2>Explored on Waylore</h2></div>
          <ul className="shots">
            {cities!.map((c) => (
              <li key={c.key} className="photo shot on-photo">
                <Photo photo={c.photo} />
                <button className="open" onClick={() => go(`/explore?city=${encodeURIComponent(c.key)}`)}><h3>{c.name}</h3><small>{c.country}</small></button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function City({ name }: { name: string }) {
  const session = useSession();
  const toast = useToast();
  const [filter, setFilter] = useState<"all" | Kind>("all");
  const [openId, setOpenId] = useState<Id<"places"> | null>(null);
  const [waitingPlace, setWaitingPlace] = useState<Place | null>(null);
  const [searching, setSearching] = useState(false);
  const [everything, setEverything] = useState(false);

  const request = useMutation({ mutationFn: useConvexMutation(api.cities.request) });
  const { mutate } = request;
  useEffect(() => mutate({ name }), [name, mutate]);
  // If starting a search fails (say the daily limit), a city already stored still shows.
  const cityKey = request.data ?? (request.isError ? normalize(name) : undefined);
  const { data } = useQuery(convexQuery(api.cities.get, cityKey ? { key: cityKey } : "skip"));
  const failed = request.isError && !data;
  const status = data?.city.status;
  const loading = !failed && status !== "ready" && status !== "error";

  const mine = useQuery(convexQuery(api.trips.mine, session.ready ? session.auth : "skip"));
  const tripId = mine.data?.find((t) => t.cityKey === cityKey)?._id;
  const { data: trip } = useQuery(convexQuery(api.trips.get, tripId ? { ...session.auth, tripId } : "skip"));
  const latest = useRef(trip);
  latest.current = trip;

  const create = useMutation({ mutationFn: useConvexMutation(api.trips.create) });
  const addQuest = useConvexMutation(api.trips.addQuest);
  const remove = useMutation({ mutationFn: useConvexMutation(api.trips.removeQuest) });
  const heart = useMutation({ mutationFn: useConvexMutation(api.trips.heart) });
  const add = useMutation({
    mutationFn: async ({ place, trip: id }: { place: Place; trip: Id<"trips"> }) =>
      addQuest({ ...session.auth, tripId: id, type: place.kind === "event" ? "side" : "main", externalId: place.externalId }),
    onSuccess: (_, { place, trip: id }) =>
      toast({
        text: `${place.name.length > 24 ? "Added" : `${place.name} added`}`,
        action: {
          label: "Undo",
          run: () => {
            const quest = latest.current?.quests.find((q) => q.stop.externalId === place.externalId);
            if (quest) remove.mutate({ ...session.auth, tripId: id, questId: quest._id });
          },
        },
      }),
    onError: (e) => toast({ text: reason(e) }),
  });
  const wantTo = (place: Place) => {
    if (!session.ready) return session.signIn();
    if (tripId) add.mutate({ place, trip: tripId });
    else setWaitingPlace(place);
  };

  const added = new Set(trip?.quests.map((q) => q.stop.externalId));
  const dates = trip && `${trip.trip.startDate}/${trip.trip.endDate}`;
  // Events belong to dates, so they appear only for this trip's.
  const all = (data?.places ?? []).filter((p) => (p.kind === "event" ? dates && p.dates?.includes(dates) : true));
  const wanted = mixed(all.filter((p) => filter === "all" || p.kind === filter));
  const events = wanted.filter((p) => p.kind === "event");
  const shots = wanted.filter((p) => p.photo && p.kind !== "event");
  const rows = wanted.filter((p) => !p.photo && p.kind !== "event");
  const shown = everything ? rows : rows.slice(0, 8);
  const quoted = all.filter((p) => p.url).length;
  const open = data?.places.find((p) => p._id === openId);
  const title = data?.city.name ?? name;

  useGuideSubject(cityKey, title, Boolean(data?.city.researched), mixed(all.filter((p) => p.url && p.kind !== "event")).map((p) => p.name));

  return (
    <>
      <main className="page stack wide">
        <section className="photo cover short on-photo">
          <Photo photo={data?.city.photo} big eager />
          <div className="row apart">
            <Round icon="back" label="Home" tone="glass" onClick={() => go("/")} />
            <Round icon="search" label="Search another city" tone="glass" onClick={() => setSearching(true)} />
          </div>
          <div className="stack" style={{ gap: 10 }}>
            <h1 style={{ textTransform: data ? undefined : "capitalize" }}>{title}</h1>
            <div className="row wrap" aria-live="polite">
              {loading ? (
                <span className="pill sun dots">{all.length ? "Looking for what people write about" : "Finding places"}</span>
              ) : (
                <>
                  {data?.city.country && <span className="pill glass">{data.city.country}</span>}
                  {quoted > 0 && <span className="pill sun">{quoted} ideas from the web</span>}
                </>
              )}
            </div>
            <Credit photo={data?.city.photo} />
          </div>
        </section>

        {(failed || status === "error") && (
          <div className="card stack">
            <h2>{failed ? "Could not search" : `Nothing found for “${name}”`}</h2>
            <p className="quiet">{failed ? reason(request.error) : data?.city.error}</p>
            <button className="btn soft" onClick={() => mutate({ name })}>Try again</button>
          </div>
        )}
        {status === "ready" && data?.city.error && <p className="error">{data.city.error}</p>}
        {status === "ready" && !data?.city.researched && !data?.city.error && (
          <p className="card flat">These come from the map. Web ideas and the guide cover two cities for now, and {title} is not one of them.</p>
        )}

        {!failed && status !== "error" && (
          <div className="rail" role="group" aria-label="Show">
            {filters.map(([key, label]) => (
              <button key={key} className="pill" aria-pressed={filter === key} onClick={() => { setFilter(key); setEverything(false); }}>{label}</button>
            ))}
          </div>
        )}

        {loading && all.length === 0 && (
          <div className="shots" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className={`waiting shot ${i ? "" : "lead"}`} />)}</div>
        )}

        {shots.length > 0 && (
          <section>
            <div className="section-head"><h2>Worth your time</h2></div>
            <ul className="shots">
              {shots.map((p, i) => (
                <motion.li key={p._id} className={`photo shot on-photo ${i === 0 ? "lead" : ""}`} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
                  <Photo photo={p.photo} big={i === 0} eager={i < 3} />
                  <button className="open" onClick={() => setOpenId(p._id)}>
                    <h3>{p.name}</h3>
                    <small>{kindName[p.kind]}{p.url ? ` · ${siteOf(p.url)}` : ""}</small>
                  </button>
                  <AddButton place={p} added={added.has(p.externalId)} busy={add.isPending} onAdd={wantTo} tone="glass" />
                </motion.li>
              ))}
            </ul>
          </section>
        )}

        {events.length > 0 && (
          <section>
            <div className="section-head"><h2>On your dates</h2><span className="quiet small">{datesText(trip!.trip.startDate, trip!.trip.endDate)}</span></div>
            <Rows places={events} added={added} busy={add.isPending} onOpen={setOpenId} onAdd={wantTo} />
          </section>
        )}
        {filter === "event" && events.length === 0 && !loading && (
          <div className="card stack">
            <h2>{trip ? "No events found for your dates" : "Events need dates"}</h2>
            <p className="quiet">{trip ? "Nothing on the pages we searched. New events often appear closer to the day." : "Add any place, pick your days, and events for them appear here."}</p>
          </div>
        )}

        {rows.length > 0 && (
          <section>
            <div className="section-head"><h2>{filter === "food" ? "Eat and drink" : "Also nearby"}</h2></div>
            <Rows places={shown} added={added} busy={add.isPending} onOpen={setOpenId} onAdd={wantTo} />
            {rows.length > shown.length && <button className="btn soft full" style={{ marginTop: 12 }} onClick={() => setEverything(true)}>Show {rows.length - shown.length} more</button>}
          </section>
        )}
      </main>

      {trip && (
        <div className="tripbar">
          <span className="grow">
            <span className="mid">{trip.quests.length} {trip.quests.length === 1 ? "stop" : "stops"}</span>
            <span className="quiet small"> · {datesText(trip.trip.startDate, trip.trip.endDate)}</span>
          </span>
          <button className="btn small" onClick={() => go(`/trip/${tripId}`)}>Open trip</button>
        </div>
      )}

      <PlaceSheet
        place={open}
        onClose={() => setOpenId(null)}
        added={Boolean(open && added.has(open.externalId))}
        busy={add.isPending}
        onAdd={wantTo}
        hearts={open && trip ? trip.hearts.filter((h) => h.externalId === open.externalId) : undefined}
        onHeart={() => open && tripId && heart.mutate({ ...session.auth, tripId, externalId: open.externalId })}
        canAsk={Boolean(data?.city.researched)}
      />
      <DatesSheet
        open={Boolean(waitingPlace)}
        onClose={() => setWaitingPlace(null)}
        action="Start the trip"
        busy={create.isPending}
        onPick={async (startDate, endDate) => {
          try {
            const id = await create.mutateAsync({ ...session.auth, cityKey: cityKey!, startDate, endDate });
            add.mutate({ place: waitingPlace!, trip: id as Id<"trips"> });
          } catch (e) {
            toast({ text: reason(e) });
          }
          setWaitingPlace(null);
        }}
      />
      <Sheet open={searching} onClose={() => setSearching(false)} title="Search another city">
        <CitySearch flat autoFocus onDone={() => setSearching(false)} />
      </Sheet>
    </>
  );
}

function AddButton({ place, added, busy, onAdd, tone = "soft" }: { place: Place; added: boolean; busy: boolean; onAdd: (p: Place) => void; tone?: string }) {
  return added ? (
    <span className="round sun" role="img" aria-label={`${place.name} is on your trip`}><Icon name="check" /></span>
  ) : (
    <Round icon="plus" label={`Add ${place.name}`} tone={tone} disabled={busy} onClick={() => onAdd(place)} />
  );
}

function Rows({ places, added, busy, onOpen, onAdd }: { places: Place[]; added: Set<string>; busy: boolean; onOpen: (id: Id<"places">) => void; onAdd: (p: Place) => void }) {
  return (
    <ul className={`rows ${places.length > 5 ? "columns" : ""}`}>
      {places.map((p) => (
        <li key={p._id}>
          <button className="open" onClick={() => onOpen(p._id)}>
            <Tile kind={p.kind} />
            <span>
              <h3 className="clip">{p.name}</h3>
              <span className="small quiet clip" style={{ display: "block" }}>{p.quote ? `“${p.quote}”` : kindName[p.kind]}</span>
            </span>
          </button>
          <AddButton place={p} added={added.has(p.externalId)} busy={busy} onAdd={onAdd} />
        </li>
      ))}
    </ul>
  );
}

function PlaceSheet({ place, onClose, added, busy, onAdd, hearts, onHeart, canAsk }: { place?: Place; onClose: () => void; added: boolean; busy: boolean; onAdd: (p: Place) => void; hearts?: { yours: boolean }[]; onHeart: () => void; canAsk: boolean }) {
  const guide = useGuide();
  const liked = hearts?.some((h) => h.yours);
  return (
    <Sheet open={Boolean(place)} onClose={onClose} title={place?.name ?? ""} bare>
      {place && (
        <>
          <div className="photo on-photo" style={place.photo ? undefined : { aspectRatio: "2 / 1" }}>
            <Photo photo={place.photo} big />
            <div className="row apart">
              <span className="pill glass">{kindName[place.kind]}</span>
              <Round icon="close" label="Close" tone="glass" onClick={onClose} />
            </div>
            <div className="stack" style={{ gap: 6 }}>
              <p style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.15 }} aria-hidden="true">{place.name}</p>
              <Credit photo={place.photo} />
            </div>
          </div>
          {place.quote && place.url ? (
            <div className="quote">
              <blockquote>“{place.quote}”</blockquote>
              <a className="row small" style={{ gap: 6 }} href={place.url} target="_blank" rel="noreferrer">
                <Icon name="link" /> {siteOf(place.url)}, read {new Date(place.searchedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
              </a>
            </div>
          ) : (
            <p className="quiet">This place is on the map. We have not found anyone writing about it yet.</p>
          )}
          <div className="row">
            <button className="btn grow" disabled={added || busy} onClick={() => { onAdd(place); onClose(); }}>
              <Icon name={added ? "check" : "plus"} /> {added ? "On your trip" : "Add to trip"}
            </button>
            {hearts && (
              <button className={`btn soft`} style={{ padding: "0 18px", color: liked ? "var(--red)" : undefined }} aria-pressed={liked} onClick={onHeart} aria-label={`Heart ${place.name}, ${hearts.length}`}>
                <Icon name="heart" full={liked} /> {hearts.length}
              </button>
            )}
          </div>
          <div className="row wrap">
            {canAsk && <button className="btn small soft" onClick={() => { onClose(); guide.open(`What is ${place.name} known for?`); }}><Icon name="mic" /> Ask about it</button>}
            {place.lat !== undefined && (
              <a className="btn small soft" style={{ textDecoration: "none" }} href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`} target="_blank" rel="noreferrer"><Icon name="pin" /> Open in Maps</a>
            )}
          </div>
        </>
      )}
    </Sheet>
  );
}
