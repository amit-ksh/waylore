import { Camera, GeoJSONSource, Layer, Map as MapView, Marker, type CameraRef, type MapRef } from "@maplibre/maplibre-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CHECKIN_METRES, metres } from "../../../convex/lib/geo";
import { circle, framing, type Point } from "../../../shared/camera";
import { kindName, type Kind } from "../../../shared/play";
import { mapStyle } from "../../../src/world/style";
import { c, soft } from "../theme";
import { Photo, Pip, T, Toy } from "../ui";
import Globe from "./Globe";
import { followMe, useHere } from "./location";
import { setMapTools, useInset, useSceneNow, type Pin } from "./scene";

const TILT = 52;
const { projection: _globe, ...rest } = mapStyle;
// The website and the phone pin different versions of the same style types.
const flat = rest as unknown as React.ComponentProps<typeof MapView>["mapStyle"];
const nothing = { type: "FeatureCollection" as const, features: [] };
const tone = (p: Pin) => (p.done ? c.green : p.number || p.kind === "city" ? c.ink : c[p.kind]);

/** Where a point lands on the screen, near enough to tell which pins crowd each other. */
const spread = (p: Point, zoom: number, bearing: number) => {
  const k = 512 * 2 ** zoom;
  const x = ((p.lng + 180) / 360) * k;
  const y = (0.5 - Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360)) / (2 * Math.PI)) * k;
  const a = (-bearing * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: (x * Math.sin(a) + y * Math.cos(a)) * 0.66 };
};

function PinView({ pin, tiny, selected }: { pin: Pin; tiny: boolean; selected: boolean }) {
  const color = tone(pin);
  const size = tiny ? 26 : selected ? 70 : 54;
  const rim = tiny ? 2 : 4;
  return (
    <Animated.View entering={ZoomIn.springify().damping(13)} style={{ alignItems: "center", paddingTop: 8, paddingHorizontal: 8 }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, padding: rim, backgroundColor: color, outlineWidth: pin.taken && !pin.number && !pin.done && !tiny ? 4 : 0, outlineColor: c.lime, outlineStyle: "solid" }}>
        {pin.photo && !tiny ? (
          <Photo photo={pin.photo} kind={pin.kind as Kind} style={{ flex: 1, borderRadius: size, borderWidth: 2.5, borderColor: "#fff" }} />
        ) : (
          <View style={{ flex: 1, borderRadius: size, borderWidth: tiny ? 1.5 : 2.5, borderColor: "#fff", backgroundColor: soft[pin.kind as Kind] ?? c.lime, alignItems: "center", justifyContent: "center" }}><Toy name={pin.kind === "city" ? "flag" : pin.kind} size={size * 0.56} /></View>
        )}
      </View>
      <View style={{ width: 0, height: 0, marginTop: tiny ? -1 : -3, borderLeftWidth: tiny ? 4 : 8, borderRightWidth: tiny ? 4 : 8, borderTopWidth: tiny ? 5 : 11, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: color }} />
      {!tiny && (pin.done || pin.number) ? (
        <View style={{ position: "absolute", top: 2, right: 2, minWidth: 25, height: 25, borderRadius: 13, paddingHorizontal: 4, borderWidth: 2.5, borderColor: "#fff", backgroundColor: pin.done ? c.green : c.lime, alignItems: "center", justifyContent: "center" }}><T w={800} size={12} allowFontScaling={false} color={pin.done ? "#fff" : c.ink} style={{ lineHeight: 15 }}>{pin.done ? "✓" : pin.number}</T></View>
      ) : null}
    </Animated.View>
  );
}

function You() {
  const calm = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!calm) t.value = withRepeat(withTiming(1, { duration: 2200 }), -1);
  }, [calm]);
  const ping = useAnimatedStyle(() => ({ opacity: 1 - t.value, transform: [{ scale: 0.6 + t.value * 1.5 }] }));
  return (
    <View style={{ width: 100, height: 84, alignItems: "center", justifyContent: "flex-end" }} accessible accessibilityLabel="You are here">
      <Animated.View style={[{ position: "absolute", bottom: 1, width: 46, height: 22, borderRadius: 23, borderWidth: 3, borderColor: c.ink }, ping]} />
      <View style={{ position: "absolute", bottom: 3, width: 34, height: 15, borderRadius: 17, backgroundColor: "rgba(16,19,15,0.25)" }} />
      <Pip pose="walk" size={64} />
    </View>
  );
}

export default function WorldMap() {
  const scene = useSceneNow();
  const inset = useInset();
  const here = useHere();
  const screen = useWindowDimensions();
  const edge = useSafeAreaInsets();
  const calm = useReducedMotion();
  const camera = useRef<CameraRef>(null);
  const map = useRef<MapRef>(null);
  const [view, setView] = useState({ zoom: 13, bearing: -14 });
  const touched = useRef(0);
  const pad = useRef({ top: 0, bottom: 0, left: 0, right: 0 });
  const { place, target, selected, pins } = scene;
  const room = { ...inset, left: 0 };
  const padding = { top: Math.round(inset.top), bottom: Math.round(inset.bottom), left: 0, right: 0 };
  pad.current = padding;

  // --- one rule for the camera, as on the website ---
  const lineKey = scene.line ? `${scene.line.length}:${scene.line[0]}:${scene.line.at(-1)}` : "";
  const crowd = place ? `${pins.length > 0}${pins.length > 6}${pins.filter((p) => p.photo).length > 5}${pins.find((p) => p.number)?.id ?? ""}` : "";
  const goal = `${place?.key ?? "globe"}|${selected ?? ""}|${target ? `${target.lat},${target.lng}|${lineKey}|${Boolean(here)}` : crowd}`;
  const went = useRef({ goal: "", at: 0, place: "" });
  useEffect(() => {
    const cam = camera.current;
    if (!cam || !place) {
      went.current = { goal: "", at: 0, place: "" };
      return;
    }
    const before = went.current;
    const arriving = before.place !== place.key;
    const chosen = goal.slice(0, goal.lastIndexOf("|")) !== before.goal.slice(0, before.goal.lastIndexOf("|"));
    // Someone who has taken hold of the map keeps it, until they choose something new.
    if (!arriving && !chosen && touched.current > before.at) return;
    went.current = { goal, at: Date.now(), place: place.key };
    let to: { center: [number, number]; zoom: number; pitch: number; bearing: number };
    if (target) {
      const line = scene.line ?? [];
      const points: Point[] = [target];
      for (let i = 0; i < line.length; i += 2) points.push({ lng: line[i], lat: line[i + 1] });
      if (here && metres(here, target) < 60_000) points.push(here);
      to = framing(screen, points, { ...room, top: room.top + 44 }, 45, 0, 16.6);
    } else {
      const picked = selected ? pins.find((p) => p.id === selected) : undefined;
      const near = pins.filter((p) => metres(p, place) < (place.reach ?? 9000) || p.number).sort((a, b) => b.rank - a.rank).slice(0, 12);
      to = picked ? { center: [picked.lng, picked.lat], zoom: 15.5, pitch: TILT, bearing: -14 } : near.length ? framing(screen, near, room, TILT, -14, 15) : { center: [place.lng, place.lat], zoom: place.reach ? 13 - Math.log2(place.reach / 5000) : 13, pitch: TILT, bearing: -14 };
    }
    if (arriving) cam.jumpTo({ ...to, zoom: to.zoom - (calm ? 0 : 1.6), padding });
    if (arriving && calm) return;
    // The globe is still closing in over the map, so land just after it.
    const timer = setTimeout(() => cam.easeTo({ ...to, padding, duration: calm ? 0 : arriving ? 1500 : 900 }), arriving ? 500 : 0);
    return () => clearTimeout(timer);
  }, [goal, padding.top, padding.bottom, screen.width, screen.height]);

  useEffect(() => {
    let tilted = true;
    setMapTools({
      tilt: () => {
        tilted = !tilted;
        // Seen from above the ground takes more room, so step back a little.
        void map.current?.getViewState().then(({ center, zoom }) => camera.current?.easeTo({ center, zoom: zoom + (tilted ? 0.4 : -0.4), pitch: tilted ? TILT : 0, bearing: tilted ? -14 : 0, padding: pad.current, duration: 700 }));
        return tilted;
      },
      findMe: async () => {
        const at = await followMe();
        if (at) {
          touched.current = Date.now() + 1;
          camera.current?.flyTo({ center: [at.lng, at.lat], zoom: 15.5, padding: pad.current, duration: 1400 });
        }
        return Boolean(at);
      },
    });
    return () => void setMapTools(null);
  }, []);

  // --- small pins make way for important ones ---
  const tiny = useMemo(() => {
    const kept: { x: number; y: number }[] = [];
    const out = new Set<string>();
    const gap = view.zoom > 16 ? 34 : 50;
    for (const p of [...pins].sort((a, b) => Number(b.id === selected) - Number(a.id === selected) || b.rank - a.rank)) {
      const at = spread(p, view.zoom, view.bearing);
      if (kept.some((k) => Math.abs(k.x - at.x) < gap && Math.abs(k.y - at.y) < gap)) out.add(p.id);
      else kept.push(at);
    }
    return out;
  }, [pins, selected, view]);
  // Far more pins than anyone can read at once only slow the phone down.
  const shown = useMemo(() => (place ? [...pins].sort((a, b) => a.rank - b.rank).slice(-45) : []), [pins, place]);

  const line = useMemo(() => {
    const l = scene.line;
    return l && l.length > 3 ? { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2], l[i * 2 + 1]]) } } : nothing;
  }, [lineKey]);
  const zone = useMemo(() => (target ? circle(target, CHECKIN_METRES) : nothing), [target?.lat, target?.lng]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        mapStyle={flat}
        androidView="texture"
        attribution={false}
        logo={false}
        compass={false}
        scaleBar={false}
        onRegionDidChange={({ nativeEvent: e }) => {
          if (e.userInteraction) touched.current = Date.now();
          setView((was) => (Math.abs(was.zoom - e.zoom) > 0.25 || Math.abs(was.bearing - e.bearing) > 8 ? { zoom: e.zoom, bearing: e.bearing } : was));
        }}
      >
        <Camera ref={camera} initialViewState={{ center: [77.59, 12.97], zoom: 11, pitch: 0, bearing: 0 }} />
        <GeoJSONSource id="zone" data={zone}>
          <Layer id="zone-fill" type="fill" beforeId="buildings" paint={{ "fill-color": "#c8ee2b", "fill-opacity": 0.32 }} />
          <Layer id="zone-edge" type="line" beforeId="buildings" paint={{ "line-color": c.ink, "line-width": 2, "line-dasharray": [2, 2] }} />
        </GeoJSONSource>
        <GeoJSONSource id="route" data={line}>
          <Layer id="route-edge" type="line" layout={{ "line-cap": "round", "line-join": "round" }} paint={{ "line-color": c.ink, "line-width": ["interpolate", ["linear"], ["zoom"], 11, 6, 16, 13] }} />
          <Layer id="route-line" type="line" layout={{ "line-cap": "round", "line-join": "round" }} paint={{ "line-color": c.lime, "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3, 16, 8] }} />
        </GeoJSONSource>
        {shown.map((p) => (
          <Marker key={p.id} id={p.id} lngLat={[p.lng, p.lat]} anchor="bottom">
            <Pressable accessibilityRole="button" accessibilityLabel={`${p.number ? `Stop ${p.number}, ` : ""}${p.name}${p.kind === "city" ? "" : `, ${kindName[p.kind].toLowerCase()}`}${p.done ? ", done" : ""}`} hitSlop={tiny.has(p.id) ? 6 : 0} onPress={() => scene.onPick?.(p.id)}>
              <PinView pin={p} tiny={tiny.has(p.id) && p.id !== selected} selected={p.id === selected} />
            </Pressable>
          </Marker>
        ))}
        {place && (scene.crew ?? []).map((m) => (
          <Marker key={`mate-${m.id}`} id={`mate-${m.id}`} lngLat={[m.lng, m.lat]} anchor="bottom">
            <View style={{ alignItems: "center" }} accessible accessibilityLabel={`${m.name} is here`}>
              <View style={{ paddingHorizontal: 9, paddingVertical: 1, borderRadius: 99, backgroundColor: c.ink, marginBottom: 3 }}><T w={700} size={13} color="#fff">{m.name}</T></View>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "#ad0f4b", borderWidth: 3, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}><T w={800} size={17} color="#fff">{m.name.slice(0, 1).toUpperCase()}</T></View>
            </View>
          </Marker>
        ))}
        {place && here && <Marker id="you" lngLat={[here.lng, here.lat]} anchor="bottom"><You /></Marker>}
      </MapView>
      {/* Keeps the clock and signal readable over the map. */}
      {place && <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: edge.top + 16, experimental_backgroundImage: "linear-gradient(to bottom, rgba(255,255,255,0.95) 45%, rgba(255,255,255,0))" }} />}
      <Globe pins={place ? [] : pins} onPick={scene.onPick} top={inset.top} bottom={inset.bottom} shown={!place} to={place} />
      {place && (
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL("https://openfreemap.org")} style={{ position: "absolute", left: 10, bottom: inset.bottom + 5, paddingHorizontal: 8, paddingVertical: 1, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.8)" }}><T size={10} color={c.ink2} allowFontScaling={false}>OpenFreeMap © OpenMapTiles, data © OpenStreetMap</T></Pressable>
      )}
    </View>
  );
}
