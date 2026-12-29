import { useEffect, useRef, useState } from "react";
import { Map as MapView, Marker, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { CHECKIN_METRES, metres } from "../../convex/lib/geo";
import { onPhone } from "../lib";
import { kindName, thumb } from "../ui";
import { followMe, useHere } from "./location";
import { setMapTools } from "./tools";
import { useInset, useSceneNow, type Pin } from "./scene";
import { mapStyle } from "./style";

setWorkerUrl(workerUrl);

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const TILT = 52;

/** The zoom at which the whole globe fits the space the panels leave free. */
function globeView(inset: { left: number; bottom: number }) {
  const w = innerWidth - inset.left;
  const h = innerHeight - inset.bottom;
  const lat = 16;
  const across = Math.min(w * 0.94, h * 0.86, 820);
  return { zoom: Math.log2((across * Math.PI) / 512) + Math.log2(Math.cos((lat * Math.PI) / 180)), lat };
}

type Point = { lat: number; lng: number };
/** The camera that shows every point inside the space the panels leave free, allowing for tilt and tall pins. */
function framing(points: Point[], inset: { left: number; bottom: number; top: number }, pitch: number, bearing: number, closest: number) {
  const x = (p: Point) => (p.lng + 180) / 360;
  const y = (p: Point) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360)) / (2 * Math.PI);
  const turn = (-bearing * Math.PI) / 180;
  const flat = points.map((p) => ({ x: x(p) * Math.cos(turn) - y(p) * Math.sin(turn), y: x(p) * Math.sin(turn) + y(p) * Math.cos(turn) }));
  const [l, r] = [Math.min(...flat.map((p) => p.x)), Math.max(...flat.map((p) => p.x))];
  const [t, b] = [Math.min(...flat.map((p) => p.y)), Math.max(...flat.map((p) => p.y))];
  const w = Math.max(120, innerWidth - inset.left - 84);
  const h = Math.max(120, innerHeight - inset.top - inset.bottom - 116);
  // Tilting squeezes the ground from top to bottom but brings the near side closer, so leave a little spare.
  const zoom = Math.min(closest, Math.log2(w / (512 * Math.max(1e-7, r - l))) - 0.12, Math.log2(h / (512 * Math.max(1e-7, b - t) * Math.cos((pitch * Math.PI) / 180))) - 0.2);
  const mid = { x: (l + r) / 2, y: (t + b) / 2 };
  // Pins stand above their spot, so aim a little higher.
  mid.y -= 26 / (512 * 2 ** zoom * Math.cos((pitch * Math.PI) / 180));
  const at = { x: mid.x * Math.cos(-turn) - mid.y * Math.sin(-turn), y: mid.x * Math.sin(-turn) + mid.y * Math.cos(-turn) };
  return { center: [at.x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * at.y))) * 180) / Math.PI] as [number, number], zoom, pitch, bearing };
}

/** A circle on the ground, for how close a check-in must be. */
function circle(at: { lat: number; lng: number }, radius: number) {
  const ring = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI;
    return [at.lng + ((radius / 111_320) * Math.cos(a)) / Math.cos((at.lat * Math.PI) / 180), at.lat + (radius / 110_540) * Math.sin(a)];
  });
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [ring] } };
}
const nothing = { type: "FeatureCollection" as const, features: [] };
const shape = (line?: number[]) =>
  line && line.length > 3
    ? { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: Array.from({ length: line.length / 2 }, (_, i) => [line[i * 2], line[i * 2 + 1]]) } }
    : nothing;

function draw(pin: Pin, pick: () => void) {
  const el = document.createElement("div");
  el.className = "pin-spot";
  const b = document.createElement("button");
  b.type = "button";
  b.className = `pin ${pin.kind} ${pin.done ? "done" : pin.taken ? "taken" : ""} ${pin.number ? "main" : ""}`;
  b.setAttribute("aria-label", `${pin.number ? `Stop ${pin.number}, ` : ""}${pin.name}${pin.kind === "city" ? "" : `, ${kindName[pin.kind].toLowerCase()}`}${pin.done ? ", done" : ""}`);
  b.onclick = (e) => {
    e.stopPropagation();
    pick();
  };
  const face = document.createElement("span");
  face.className = "pin-face";
  const img = new Image();
  img.alt = "";
  const toy = pin.kind === "city" ? "/toys/flag.webp" : `/toys/${pin.kind}.webp`;
  img.src = pin.photo ? thumb(pin.photo.url) : toy;
  if (!pin.photo) img.className = "toy";
  img.onerror = () => {
    if (img.className === "toy") return;
    img.className = "toy";
    img.src = toy;
  };
  face.append(img);
  b.append(face);
  if (pin.done || pin.number) {
    const tag = document.createElement("span");
    tag.className = "pin-tag";
    tag.textContent = pin.done ? "✓" : String(pin.number);
    b.append(tag);
  }
  if (pin.kind === "city") {
    const text = document.createElement("span");
    text.className = "pin-name";
    text.textContent = pin.name;
    b.append(text);
  }
  el.append(b);
  return { el, b };
}

export default function WorldMap() {
  const scene = useSceneNow();
  const inset = useInset();
  const here = useHere();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapView | null>(null);
  const pins = useRef(new Map<string, { marker: Marker; b: HTMLButtonElement; pin: Pin }>());
  const you = useRef<{ marker: Marker; at: { lat: number; lng: number } } | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const now = useRef({ scene, inset });
  now.current = { scene, inset };
  const touched = useRef(0);
  const padding = { top: inset.top, bottom: inset.bottom, left: inset.left, right: 0 };

  /** Small pins stay out of the way of important ones. */
  const makeRoom = useRef(() => {});
  makeRoom.current = () => {
    const view = map.current;
    if (!view) return;
    const kept: { x: number; y: number }[] = [];
    const all = [...pins.current.values()].sort((a, b) => Number(b.pin.id === now.current.scene.selected) - Number(a.pin.id === now.current.scene.selected) || b.pin.rank - a.pin.rank);
    const near = view.getZoom() > 16 ? 34 : 54;
    all.forEach(({ marker, b, pin }, i) => {
      const at = view.project(marker.getLngLat());
      const crowded = pin.kind !== "city" && kept.some((k) => Math.abs(k.x - at.x) < near && Math.abs(k.y - at.y) < near);
      if (!crowded) kept.push(at);
      b.classList.toggle("tiny", crowded);
      marker.getElement().style.zIndex = String(crowded ? 1 : 200 - i);
    });
  };

  useEffect(() => {
    const first = now.current.scene.place;
    const globe = globeView(now.current.inset);
    let view: MapView;
    try {
      view = new MapView({
        container: box.current!,
        style: mapStyle,
        center: first ? [first.lng, first.lat] : [70, globe.lat],
        zoom: first ? 13 : globe.zoom,
        pitch: first ? TILT : 0,
        bearing: first ? -14 : 0,
        maxPitch: 68,
        attributionControl: false,
        fadeDuration: 150,
        canvasContextAttributes: { antialias: !onPhone() },
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = view;
    view.touchZoomRotate.enableRotation();
    view.on("load", () => {
      view.addSource("zone", { type: "geojson", data: nothing });
      view.addSource("route", { type: "geojson", data: nothing, lineMetrics: true });
      const round = { "line-cap": "round", "line-join": "round" } as const;
      view.addLayer({ id: "zone", type: "fill", source: "zone", paint: { "fill-color": "#c8ee2b", "fill-opacity": 0.32 } }, "buildings");
      view.addLayer({ id: "zone-edge", type: "line", source: "zone", paint: { "line-color": "#10130f", "line-width": 2, "line-dasharray": [2, 2] } }, "buildings");
      view.addLayer({ id: "route-edge", type: "line", source: "route", layout: round, paint: { "line-color": "#10130f", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 6, 16, 13] } });
      view.addLayer({ id: "route", type: "line", source: "route", layout: round, paint: { "line-color": "#d7f64a", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3, 16, 8] } });
      view.addLayer({
        id: "route-way",
        type: "symbol",
        source: "route",
        layout: { "symbol-placement": "line", "symbol-spacing": 46, "text-field": "›", "text-font": ["Noto Sans Bold"], "text-size": ["interpolate", ["linear"], ["zoom"], 12, 12, 16, 24], "text-keep-upright": false, "text-allow-overlap": true, "text-ignore-placement": true, "text-offset": [0, -0.08] },
        paint: { "text-color": "#10130f" },
      });
      setReady(true);
    });
    // From far away Pip would only cover the city.
    const far = () => box.current?.classList.toggle("far", view.getZoom() < 9);
    far();
    view.on("zoom", () => {
      far();
      makeRoom.current();
    });
    view.on("moveend", () => makeRoom.current());
    for (const type of ["mousedown", "touchstart", "wheel"] as const) view.on(type, () => (touched.current = Date.now()));

    // The globe turns slowly until someone takes hold of it.
    let frame = 0;
    let last = performance.now();
    const spin = (t: number) => {
      const gap = Math.min(60, t - last);
      last = t;
      if (!now.current.scene.place && Date.now() - touched.current > 2500 && !view.isMoving() && !document.hidden && !still()) {
        const at = view.getCenter();
        view.jumpTo({ center: [at.lng + gap * 0.0042, at.lat] });
      }
      frame = requestAnimationFrame(spin);
    };
    frame = requestAnimationFrame(spin);

    setMapTools({
      tilt: () => {
        const flat = view.getPitch() > 10;
        view.easeTo({ pitch: flat ? 0 : TILT, bearing: flat ? 0 : -14, duration: 700 });
        return !flat;
      },
      findMe: async () => {
        const at = await followMe();
        if (at) view.flyTo({ center: [at.lng, at.lat], zoom: Math.max(15, view.getZoom()), duration: 1400 });
        return Boolean(at);
      },
    });
    return () => {
      cancelAnimationFrame(frame);
      setMapTools(null);
      pins.current.clear();
      you.current = null;
      view.remove();
      map.current = null;
      setReady(false);
    };
  }, []);

  // --- pins ---
  const pinKey = scene.pins.map((p) => `${p.id}${p.number ?? ""}${p.taken ? "t" : ""}${p.done ? "d" : ""}${p.photo ? "p" : ""}${p.lat}`).join();
  useEffect(() => {
    const view = map.current;
    if (!view) return;
    const wanted = new Map(scene.pins.map((p) => [p.id, p]));
    for (const [id, old] of pins.current) {
      const next = wanted.get(id);
      if (next && JSON.stringify({ ...next, rank: 0 }) === JSON.stringify({ ...old.pin, rank: 0 })) {
        old.pin = next;
        wanted.delete(id);
        continue;
      }
      old.marker.remove();
      pins.current.delete(id);
    }
    let i = 0;
    for (const pin of wanted.values()) {
      const { el, b } = draw(pin, () => now.current.scene.onPick?.(pin.id));
      b.style.setProperty("--wait", `${Math.min(i++, 24) * 28}ms`);
      const marker = new Marker({ element: el, anchor: "bottom", opacityWhenCovered: "0" }).setLngLat([pin.lng, pin.lat]).addTo(view);
      pins.current.set(pin.id, { marker, b, pin });
    }
    makeRoom.current();
  }, [pinKey, ready]);

  useEffect(() => {
    pins.current.forEach(({ b }, id) => b.setAttribute("aria-pressed", String(id === scene.selected)));
    makeRoom.current();
  }, [scene.selected, pinKey]);

  // --- camera ---
  const placeKey = scene.place?.key ?? "";
  const travelling = Boolean(scene.target);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const view = map.current;
    if (!view) return;
    const arriving = shown.current !== placeKey;
    const first = shown.current === null;
    shown.current = placeKey;
    if (!scene.place) {
      const globe = globeView(inset);
      const to = { center: [first ? 70 : view.getCenter().lng, globe.lat] as [number, number], zoom: globe.zoom, pitch: 0, bearing: 0, padding };
      if (first) view.jumpTo(to);
      else view.flyTo({ ...to, duration: arriving ? 2200 : 500 });
      return;
    }
    if (travelling) return;
    const picked = scene.selected ? pins.current.get(scene.selected)?.marker.getLngLat() : undefined;
    if (picked) view.easeTo({ center: picked, zoom: Math.max(15.4, Math.min(16.4, view.getZoom())), padding, duration: 700 });
    else if (arriving) view.flyTo({ center: [scene.place.lng, scene.place.lat], zoom: 13, pitch: TILT, bearing: -14, padding, duration: first ? 0 : 3600, curve: 1.5 });
    else view.easeTo({ padding, duration: 350 });
  }, [placeKey, scene.selected, inset.bottom, inset.left, inset.top, travelling]);

  // Frame the best places once they arrive, so the first look at a city is full of quests.
  const framed = useRef("");
  useEffect(() => {
    const view = map.current;
    if (!view || !scene.place || travelling || scene.selected) return;
    const frame = `${placeKey}:${scene.pins.length > 6}:${scene.pins.some((p) => p.number)}`;
    if (framed.current === frame || !scene.pins.length) return;
    framed.current = frame;
    const near = scene.pins.filter((p) => metres(p, scene.place!) < 9000 || p.number).sort((a, b) => b.rank - a.rank).slice(0, 12);
    const fit = () => {
      if (now.current.scene.selected || now.current.scene.target) return;
      view.easeTo({ ...framing(near, now.current.inset, TILT, -14, 15), padding: { ...now.current.inset, right: 0 }, duration: 1100 });
    };
    if (view.isMoving()) view.once("moveend", fit);
    else fit();
  }, [placeKey, pinKey, travelling]);

  // --- the way there ---
  const lineKey = scene.line ? `${scene.line.length}:${scene.line[0]}:${scene.line.at(-1)}` : "";
  useEffect(() => {
    const view = map.current;
    if (!view || !ready) return;
    (view.getSource("route") as GeoJSONSource).setData(shape(scene.line));
    (view.getSource("zone") as GeoJSONSource).setData(scene.target ? circle(scene.target, CHECKIN_METRES) : nothing);
  }, [lineKey, scene.target?.lat, scene.target?.lng, ready]);

  useEffect(() => {
    const view = map.current;
    if (!view || !scene.target) return;
    if (Date.now() - touched.current < 6000 && lineKey) return;
    const line = scene.line ?? [];
    const points: Point[] = [scene.target];
    for (let i = 0; i < line.length; i += 2) points.push({ lng: line[i], lat: line[i + 1] });
    if (here && metres(here, scene.target) < 60_000) points.push(here);
    view.easeTo({ ...framing(points, inset, 45, 0, 16.8), padding, duration: 1200 });
  }, [lineKey, scene.target?.lat, scene.target?.lng, inset.bottom, inset.top, Boolean(here)]);

  // --- Pip is you ---
  useEffect(() => {
    const view = map.current;
    if (!view || !here) return;
    if (!you.current) {
      const el = document.createElement("div");
      el.className = "you";
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", "You are here");
      const img = new Image();
      img.src = "/toys/pip-walk.webp";
      img.alt = "";
      el.append(img);
      el.style.zIndex = "300";
      you.current = { marker: new Marker({ element: el, anchor: "bottom", opacityWhenCovered: "0" }).setLngLat([here.lng, here.lat]).addTo(view), at: here };
      return;
    }
    // Glide to the new spot, so Pip walks rather than jumps.
    const from = you.current.at;
    const start = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      const at = { lat: from.lat + (here.lat - from.lat) * k, lng: from.lng + (here.lng - from.lng) * k };
      you.current!.at = at;
      you.current!.marker.setLngLat([at.lng, at.lat]);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [here, ready]);

  return (
    <div className={`world ${scene.place ? "" : "space"}`}>
      <div ref={box} className="world-map" role="region" aria-label="Map" />
      {failed && <p className="world-off">The map cannot be shown on this device. Everything on it is also in the list.</p>}
      <a className="map-credit" style={{ bottom: inset.bottom + 5, ...(scene.place ? { left: inset.left + 10 } : { right: 10 }) }} href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap © OpenMapTiles, data © OpenStreetMap</a>
    </div>
  );
}
