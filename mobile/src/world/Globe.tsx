import { Canvas, Fill, Shader, Skia, ImageShader, useImage } from "@shopify/react-native-skia";
import { useEffect, useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, withDecay, withTiming, type SharedValue } from "react-native-reanimated";
import { c, font } from "../theme";
import { Photo, T } from "../ui";
import type { Pin } from "./scene";

// Native maps are flat, so the globe is its own small picture: the world wrapped round a ball, one pixel at a time.
const ball = Skia.RuntimeEffect.Make(`
uniform shader world;
uniform float2 mid;
uniform float radius;
uniform float turn;
uniform float lean;
uniform float2 size;
half4 main(float2 p) {
  float far = distance(p, float2(size.x * 0.5, size.y * 0.34)) / size.y;
  half3 sky = mix(half3(0.985, 1.0, 0.91), half3(0.914, 0.984, 0.612), half(smoothstep(0.0, 0.34, far)));
  sky = mix(sky, half3(0.843, 0.965, 0.29), half(smoothstep(0.30, 0.74, far)));
  float2 d = (p - mid) / radius;
  float r2 = dot(d, d);
  float edge = 1.5 / radius;
  float r = sqrt(r2);
  half glow = half(0.30 * smoothstep(1.16, 1.0, r));
  half3 back = mix(sky, half3(1.0), glow);
  if (r > 1.0 + edge) return half4(back, 1.0);
  float z = sqrt(max(0.0, 1.0 - r2));
  float y = -d.y * cos(lean) + z * sin(lean);
  float k = z * cos(lean) + d.y * sin(lean);
  float lat = asin(clamp(y, -1.0, 1.0));
  float lng = turn + atan(d.x, k);
  float u = fract(lng / 6.2831853 + 0.5);
  half3 col = world.eval(float2(u * 2048.0, (0.5 - lat / 3.14159265) * 1024.0)).rgb;
  float light = 0.90 + 0.16 * clamp(dot(normalize(float3(d.x, d.y, z + 0.001)), normalize(float3(-0.5, -0.65, 0.6))), -0.4, 1.0);
  col = clamp(col * half(light), 0.0, 1.0);
  col = mix(col, half3(1.0), half(0.22 * pow(1.0 - z, 4.0)));
  return half4(mix(col, back, half(smoothstep(1.0 - edge, 1.0 + edge, r))), 1.0);
}`)!;
const LEAN = (16 * Math.PI) / 180;

/** Turns by itself until someone takes hold of it. `to` flies in over a city and fades to the map. */
export default function Globe({ pins, onPick, bottom, top, to, shown }: { pins: Pin[]; onPick?: (id: string) => void; bottom: number; top: number; to: { lat: number; lng: number } | null; shown: boolean }) {
  const { width, height } = useWindowDimensions();
  const world = useImage(require("../../assets/world.jpg"));
  const calm = useReducedMotion();
  const turn = useSharedValue((78 * Math.PI) / 180);
  const lean = useSharedValue(LEAN);
  const zoom = useSharedValue(1);
  const fade = useSharedValue(shown ? 1 : 0);
  const held = useSharedValue(false);
  const free = Math.max(160, height - bottom - top);
  const base = Math.min(width * 0.43, free * 0.44);
  const cy = useSharedValue(top + free / 2);
  const radius = useSharedValue(base);
  const [there, setThere] = useState(shown);

  useEffect(() => {
    cy.value = withTiming(top + free / 2, { duration: 350 });
    radius.value = withTiming(base, { duration: 350 });
  }, [free, top, base]);
  useEffect(() => {
    if (shown) {
      setThere(true);
      fade.value = withTiming(1, { duration: 450 });
      zoom.value = withTiming(1, { duration: calm ? 0 : 900, easing: Easing.out(Easing.cubic) });
      lean.value = withTiming(LEAN, { duration: 900 });
      return;
    }
    if (to && !calm) {
      const full = 2 * Math.PI;
      let goal = (to.lng * Math.PI) / 180;
      goal += Math.round((turn.value - goal) / full) * full;
      turn.value = withTiming(goal, { duration: 900, easing: Easing.inOut(Easing.cubic) });
      lean.value = withTiming((to.lat * Math.PI) / 180, { duration: 900, easing: Easing.inOut(Easing.cubic) });
      zoom.value = withTiming(7, { duration: 1300, easing: Easing.in(Easing.cubic) });
    }
    fade.value = withTiming(0, { duration: calm ? 0 : to ? 1250 : 300, easing: Easing.in(Easing.poly(4)) });
    const timer = setTimeout(() => setThere(false), to ? 1300 : 320);
    return () => clearTimeout(timer);
  }, [shown, to?.lat, to?.lng]);

  useFrameCallback(({ timeSincePreviousFrame: ms }) => {
    if (!held.value && fade.value === 1 && !calm) turn.value += (Math.min(60, ms ?? 16) * 0.0042 * Math.PI) / 180;
  }, there);

  const spin = Gesture.Pan()
    .onBegin(() => { held.value = true; })
    .onChange((e) => {
      turn.value -= e.changeX / radius.value;
      lean.value = Math.max(-1.1, Math.min(1.1, lean.value + e.changeY / radius.value));
    })
    .onFinalize((e) => {
      turn.value = withDecay({ velocity: -e.velocityX / radius.value, deceleration: 0.996 }, () => { held.value = false; });
    });
  const uniforms = useDerivedValue(() => ({ mid: [width / 2, cy.value], radius: radius.value * zoom.value, turn: turn.value, lean: lean.value, size: [width, height] }));
  const seen = useAnimatedStyle(() => ({ opacity: fade.value }));
  if (!there) return null;
  return (
    <Animated.View style={[{ position: "absolute", width, height }, seen]} pointerEvents={shown ? "auto" : "none"}>
      <GestureDetector gesture={spin}>
        <View style={{ flex: 1 }} accessible accessibilityLabel="Globe. Cities people have explored are listed below.">
          <Canvas style={{ flex: 1, backgroundColor: c.lime }}>
            {world && <Fill><Shader source={ball} uniforms={uniforms}><ImageShader image={world} tx="repeat" ty="clamp" x={0} y={0} width={2048} height={1024} fit="fill" /></Shader></Fill>}
          </Canvas>
        </View>
      </GestureDetector>
      {shown && world && pins.map((p) => <City key={p.id} pin={p} turn={turn} lean={lean} cy={cy} radius={radius} zoom={zoom} cx={width / 2} onPick={onPick} />)}
    </Animated.View>
  );
}

function City({ pin, turn, lean, cx, cy, radius, zoom, onPick }: { pin: Pin; turn: SharedValue<number>; lean: SharedValue<number>; cx: number; cy: SharedValue<number>; radius: SharedValue<number>; zoom: SharedValue<number>; onPick?: (id: string) => void }) {
  const lat = (pin.lat * Math.PI) / 180;
  const lng = (pin.lng * Math.PI) / 180;
  const at = useAnimatedStyle(() => {
    const d = lng - turn.value;
    const front = Math.sin(lean.value) * Math.sin(lat) + Math.cos(lean.value) * Math.cos(lat) * Math.cos(d);
    const x = Math.cos(lat) * Math.sin(d);
    const y = Math.cos(lean.value) * Math.sin(lat) - Math.sin(lean.value) * Math.cos(lat) * Math.cos(d);
    const r = radius.value * zoom.value;
    return { opacity: front > 0.12 ? 1 : 0, transform: [{ translateX: cx + x * r - 60 }, { translateY: cy.value - y * r - 60 }, { scale: front > 0.12 ? 1 : 0.01 }] };
  });
  return (
    <Animated.View style={[{ position: "absolute", width: 120, alignItems: "center" }, at]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${pin.name}. Open its map`} onPress={() => onPick?.(pin.id)} style={{ alignItems: "center" }}>
        <View style={{ width: 54, height: 54, borderRadius: 27, padding: 4, backgroundColor: c.ink }}><Photo photo={pin.photo} kind="flag" style={{ flex: 1, borderRadius: 23, borderWidth: 2.5, borderColor: "#fff" }} /></View>
        <View style={{ width: 0, height: 0, marginTop: -2, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 9, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: c.ink }} />
        <View style={{ marginTop: 2, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 99, backgroundColor: c.ink, maxWidth: 120 }}><T size={13} color="#fff" numberOfLines={1} style={{ fontFamily: font[600] }}>{pin.name}</T></View>
      </Pressable>
    </Animated.View>
  );
}
