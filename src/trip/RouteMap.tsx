import { useEffect, useRef, useState } from "react";
import { LngLatBounds, Map as MapView, Marker, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { locate, type Position } from "../lib";
import type { TripData } from "../Trip";
import { Round, useToast } from "../ui";

setWorkerUrl(workerUrl);

type Quest = TripData["quests"][number];
const styleUrl = (dark: boolean) => `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;

/** A street map with the main quest numbered in order. The same stops are listed beside it. */
export default function RouteMap({ quests, you, selected, onSelect, onYou }: { quests: Quest[]; you: Position | null; selected?: string; onSelect: (id: Quest["_id"]) => void; onYou: (p: Position) => void }) {
  const toast = useToast();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapView | null>(null);
  const pins = useRef(new Map<string, HTMLButtonElement>());
  const pick = useRef(onSelect);
  pick.current = onSelect;
  const [failed, setFailed] = useState(false);
  const placed = quests.filter((q) => q.stop.lat !== undefined && q.stop.lng !== undefined);
  const key = placed.map((q) => `${q._id}${q.checkins.some((c) => c.yours)}`).join();

  useEffect(() => {
    if (!placed.length) return;
    let view: MapView;
    try {
      view = new MapView({
        container: box.current!,
        style: styleUrl(matchMedia("(prefers-color-scheme: dark)").matches),
        center: [placed[0].stop.lng!, placed[0].stop.lat!],
        zoom: 12,
        attributionControl: { compact: true },
        // One finger scrolls the page, two move the map.
        cooperativeGestures: true,
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = view;
    view.on("load", () => {
      // The credit starts folded into its button, so it does not cover the map on a phone.
      box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
      const main = placed.filter((q) => q.type === "main");
      view.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: main.map((q) => [q.stop.lng!, q.stop.lat!]) } } });
      view.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2f7a50", "line-width": 4, "line-dasharray": [0.1, 2] } });
    });
    return () => {
      view.remove();
      map.current = null;
    };
  }, [placed.length === 0]);

  useEffect(() => {
    const view = map.current;
    if (!view) return;
    const markers: Marker[] = [];
    const bounds = new LngLatBounds();
    let n = 0;
    for (const q of placed) {
      const el = document.createElement("button");
      const done = q.checkins.some((c) => c.yours);
      if (q.type === "main") n++;
      el.className = `pin ${q.type} ${done ? "done" : ""}`;
      el.type = "button";
      el.textContent = q.type === "main" ? String(n) : "";
      el.setAttribute("aria-label", `${q.type === "main" ? `${n} ` : ""}${q.stop.name}${done ? ", done" : ""}`);
      el.setAttribute("aria-pressed", String(q._id === selected));
      el.onclick = () => pick.current(q._id);
      pins.current.set(q._id, el);
      markers.push(new Marker({ element: el }).setLngLat([q.stop.lng!, q.stop.lat!]).addTo(view));
      bounds.extend([q.stop.lng!, q.stop.lat!]);
    }
    view.fitBounds(bounds, { padding: 52, maxZoom: 15, duration: 0 });
    return () => {
      markers.forEach((m) => m.remove());
      pins.current.clear();
    };
  }, [key]);

  useEffect(() => {
    pins.current.forEach((el, id) => el.setAttribute("aria-pressed", String(id === selected)));
    const q = placed.find((p) => p._id === selected);
    if (q && map.current && !map.current.getBounds().contains([q.stop.lng!, q.stop.lat!])) map.current.easeTo({ center: [q.stop.lng!, q.stop.lat!] });
  }, [selected, key]);

  useEffect(() => {
    if (!you || !map.current) return;
    const el = document.createElement("div");
    el.className = "here";
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "You are here");
    const marker = new Marker({ element: el }).setLngLat([you.lng, you.lat]).addTo(map.current);
    return () => void marker.remove();
  }, [you]);

  if (!placed.length || failed) return <p className="card flat">{failed ? "The map cannot be shown on this device. Every stop is listed below." : "None of these stops has a map position yet."}</p>;
  return (
    <div style={{ position: "relative" }}>
      <div ref={box} className="map" role="region" aria-label="Map of your quest" />
      <Round
        icon="pin"
        label="Show where I am"
        style={{ position: "absolute", top: 12, right: 12, boxShadow: "var(--shadow)" }}
        onClick={async () => {
          const at = await locate();
          if (!at) return toast({ text: "Your location is not available" });
          onYou(at);
          map.current?.easeTo({ center: [at.lng, at.lat], zoom: 14 });
        }}
      />
    </div>
  );
}
