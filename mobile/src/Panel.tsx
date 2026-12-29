import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Keyboard, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Pose } from "./toys";
import { DOCK, c, shadow } from "./theme";
import { Pip } from "./ui";
import { setInset } from "./world/scene";

export type Snap = "peek" | "half" | "full";
const spring = { stiffness: 320, damping: 36, mass: 1 };

/** Everything that is not the map sits in one panel over it, pulled up and down by hand. */
export function Panel({ label, head, snap = "half", onSnap, peek = 190, scrollKey, children }: { label: string; head?: ReactNode; snap?: Snap; onSnap: (s: Snap) => void; peek?: number; scrollKey?: string; children: ReactNode }) {
  const { height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const calm = useReducedMotion();
  const under = DOCK + inset.bottom;
  const full = height - inset.top - 66;
  const rest = { peek: Math.min(full, peek + under), half: Math.min(full, Math.max(peek + under, height * 0.6)), full };
  const y = useSharedValue(full);
  const from = useSharedValue(0);
  const scrolled = useSharedValue(0);
  const list = useRef<{ scrollTo: (o: { y: number; animated: boolean }) => void } | null>(null);

  useEffect(() => {
    const to = full - rest[snap];
    y.value = calm ? to : withSpring(to, spring);
    setInset({ bottom: Math.min(rest[snap], rest.half) });
  }, [snap, full, rest.peek, rest.half, calm]);
  useEffect(() => void list.current?.scrollTo({ y: 0, animated: false }), [scrollKey]);

  const gesture = useMemo(() => {
    const stops = [full - rest.peek, full - rest.half, 0];
    const names: Snap[] = ["peek", "half", "full"];
    const pull = Gesture.Pan()
      .activeOffsetY([-9, 9])
      .failOffsetX([-14, 14])
      .onStart(() => { from.value = y.value; })
      .onUpdate((e) => {
        // A full panel scrolls its list first, and moves only once the list is back at its top.
        if (snap === "full" && (scrolled.value > 1 || e.translationY < 0)) {
          from.value = y.value - e.translationY;
          return;
        }
        y.value = Math.max(-10, Math.min(stops[0] + 20, from.value + e.translationY));
      })
      .onEnd((e) => {
        if (snap === "full" && y.value <= 0) { y.value = withSpring(0, spring); return; }
        const aim = y.value + e.velocityY * 0.16;
        let best = 0;
        for (let i = 1; i < 3; i++) if (Math.abs(stops[i] - aim) < Math.abs(stops[best] - aim)) best = i;
        y.value = withSpring(stops[best], { ...spring, velocity: e.velocityY });
        if (names[best] !== snap) scheduleOnRN(onSnap, names[best]);
      });
    // Only the list itself may move together with the panel. Rows of cards inside keep their own sideways swipe.
    return { pull, list: Gesture.Native().simultaneousWithExternalGesture(pull) };
  }, [snap, full, rest.peek, rest.half, onSnap]);
  const onScroll = useAnimatedScrollHandler((e) => { scrolled.value = e.contentOffset.y; });
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <>
    <GestureDetector gesture={gesture.pull}>
      <Animated.View accessibilityLabel={label} style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: full, backgroundColor: c.card, borderTopLeftRadius: 34, borderTopRightRadius: 34 }, shadow, { elevation: 16 }, move]}>
        <Pressable accessibilityRole="button" accessibilityLabel={snap === "peek" ? "Show more" : "Show the map"} onPress={() => onSnap(snap === "peek" ? "half" : "peek")} hitSlop={{ top: 8, bottom: 8 }} style={{ height: 26, alignItems: "center", justifyContent: "center" }}><View style={{ width: 42, height: 5, borderRadius: 3, backgroundColor: c.wellEdge }} /></Pressable>
        {head && <View style={{ paddingHorizontal: 18, paddingBottom: 14 }}>{head}</View>}
        <GestureDetector gesture={gesture.list}>
          <Animated.ScrollView ref={list as never} onScroll={onScroll} scrollEventThrottle={16} scrollEnabled={snap === "full"} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: under + 40 }}>{children}</Animated.ScrollView>
        </GestureDetector>
      </Animated.View>
    </GestureDetector>
      {/* What scrolls under the dock fades out instead of showing around it. */}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: under + 10, zIndex: 17, elevation: 17, experimental_backgroundImage: "linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,1) 26%)" }} />
    </>
  );
}

/** A card just above the dock, as tall as what is in it. */
export function Card({ label, pip, dock = true, children }: { label: string; pip?: Pose; dock?: boolean; children: ReactNode }) {
  const { height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const below = inset.bottom + (dock ? DOCK : 10);
  const lift = useSharedValue(0);
  useEffect(() => {
    // The card rides above the keyboard, so what is being typed stays in view.
    const up = Keyboard.addListener("keyboardDidShow", (e) => (lift.value = withTiming(-Math.max(0, e.endCoordinates.height - below + 10), { duration: 180 })));
    const down = Keyboard.addListener("keyboardDidHide", () => (lift.value = withTiming(0, { duration: 180 })));
    return () => {
      up.remove();
      down.remove();
    };
  }, [below]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  return (
    <Animated.View accessibilityLabel={label} style={[{ position: "absolute", left: 10, right: 10, bottom: below }, move]} onLayout={(e) => setInset({ bottom: e.nativeEvent.layout.height + below })}>
      {pip !== undefined && <View style={{ position: "absolute", left: 10, top: -92 }} pointerEvents="none"><Pip pose={pip} size={114} /></View>}
      <View style={[{ backgroundColor: c.card, borderRadius: 34, maxHeight: height * 0.7, overflow: "hidden" }, shadow]}><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 18, gap: 16 }}>{children}</ScrollView></View>
    </Animated.View>
  );
}
