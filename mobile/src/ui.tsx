import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated as Plain, KeyboardAvoidingView, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import Animated, { FadeOut, SlideInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";
import type { Doc } from "../../convex/_generated/dataModel";
import { paths, type IconName } from "../../shared/icons";
import type { Kind, ToyName } from "../../shared/play";
import { c, deep, font, s, shadow, soft } from "./theme";
import { pips, toys, type Pose } from "./toys";

export type Picture = Doc<"places">["photo"];

/** Every word in the app. Sizes follow the phone's text setting, up to a point the layout can hold. */
export function T({ w = 500, size = 16, color = c.ink, style, ...rest }: TextProps & { w?: keyof typeof font; size?: number; color?: string }) {
  return <Text maxFontSizeMultiplier={1.3} {...rest} style={[{ fontFamily: font[w], fontSize: size, lineHeight: Math.round(size * (size > 20 ? 1.15 : 1.38)), color }, style]} />;
}
export const H1 = ({ size = 25, ...p }: React.ComponentProps<typeof T>) => <T accessibilityRole="header" w={700} size={size} {...p} />;
export const H2 = ({ size = 20, ...p }: React.ComponentProps<typeof T>) => <T accessibilityRole="header" w={700} size={size} {...p} />;
export const Quiet = (p: React.ComponentProps<typeof T>) => <T size={14} color={c.ink2} {...p} />;

export const Icon = ({ name, size = 21, color = c.ink, full }: { name: IconName; size?: number; color?: string; full?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={full ? color : "none"} stroke={color} strokeWidth={name === "more" ? 3.6 : 2.1} strokeLinecap="round" strokeLinejoin="round"><Path d={paths[name]} /></Svg>
);

type Tone = "lime" | "dark" | "soft" | "white" | "danger";
const faces: Record<Tone, [string, string, string]> = { lime: [c.lime, c.limeEdge, c.ink], dark: ["#23281f", "#000", "#fff"], soft: [c.well, c.wellEdge, c.ink], white: ["#fff", "#cfd6bd", c.ink], danger: [c.rose, "#f3bcb3", c.red] };
/** Buttons stand up, and go down when pressed. */
export function Btn({ label, tone = "lime", small, icon, disabled, style, children, ...rest }: PressableProps & { label: string; tone?: Tone; small?: boolean; icon?: IconName; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const [face, edge, ink] = disabled ? ["#e6e9dc", "#ccd1bf", "#5d6457"] : faces[tone];
  const depth = small ? 4 : 5;
  const r = small ? 15 : 19;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} hitSlop={small ? 4 : 0} {...rest} style={style}>
      {({ pressed }) => (
        <View style={{ backgroundColor: edge, borderRadius: r, paddingBottom: pressed ? 0 : depth, marginTop: pressed ? depth : 0 }}>
          <View style={[s.row, { justifyContent: "center", gap: 9, backgroundColor: face, borderRadius: r, minHeight: small ? 42 : 54, paddingHorizontal: small ? 16 : 20 }]}>
            {icon && <Icon name={icon} color={ink} size={small ? 18 : 21} />}
            <T w={700} size={small ? 15 : 17} color={ink} numberOfLines={1}>{label}</T>
            {children}
          </View>
        </View>
      )}
    </Pressable>
  );
}
export const Round = ({ icon, label, big, color, style, ...rest }: PressableProps & { icon: IconName; label: string; big?: boolean; color?: string; style?: StyleProp<ViewStyle> }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} {...rest} style={({ pressed }) => [s.round, big && [{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#fff" }, shadow], pressed && { transform: [{ scale: 0.92 }] }, rest.disabled && { opacity: 0.4 }, style]}><Icon name={icon} color={color} /></Pressable>
);
export const Link = ({ label, color = c.green, icon, ...rest }: PressableProps & { label: string; color?: string; icon?: IconName }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} {...rest}><View style={[s.row, { gap: 5, minHeight: 34 }]}>{icon && <Icon name={icon} size={17} color={color} />}<T w={700} size={15} color={color} style={{ textDecorationLine: "underline" }}>{label}</T></View></Pressable>
);
export const Pill = ({ label, bg = c.well, color = c.ink, icon, style }: { label: string; bg?: string; color?: string; icon?: IconName; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.row, { gap: 6, minHeight: 28, paddingHorizontal: 12, borderRadius: 99, backgroundColor: bg, alignSelf: "flex-start" }, style]}>{icon && <Icon name={icon} size={16} color={color} />}<T w={600} size={14} color={color} style={{ flexShrink: 1 }}>{label}</T></View>
);
export const KindPill = ({ kind, label }: { kind: Kind; label: string }) => <Pill label={label} bg={soft[kind]} color={deep[kind]} />;
export const Choice = ({ label, on, ...rest }: PressableProps & { label: string; on: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} {...rest}><View style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 99, backgroundColor: on ? c.ink : c.well }}><T w={600} size={15} color={on ? c.lime : c.ink}>{label}</T></View></Pressable>
);
export function Segments<K extends string>({ options, value, onPick }: { options: readonly (readonly [K, string, IconName?])[]; value: K; onPick: (k: K) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 4, padding: 5, borderRadius: 20, backgroundColor: c.well }}>
      {options.map(([key, label, icon]) => (
        <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: key === value }} onPress={() => onPick(key)} style={[s.row, { flex: 1, minHeight: 44, borderRadius: 15, justifyContent: "center", gap: 7, backgroundColor: key === value ? c.ink : "transparent" }]}>
          {icon && <Icon name={icon} size={20} color={key === value ? c.lime : c.ink2} />}
          <T w={700} size={15} color={key === value ? c.lime : c.ink2}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}

export const Toy = ({ name, size = 40, dim }: { name: ToyName; size?: number; dim?: boolean }) => <Image source={toys[name]} style={{ width: size, height: size, opacity: dim ? 0.28 : 1 }} contentFit="contain" accessible={false} />;
export const Xp = ({ n, color = c.ink }: { n: number; color?: string }) => <View style={[s.row, { gap: 5 }]}><Toy name="coin" size={18} /><T w={700} size={14} color={color}>{n} XP</T></View>;

export const thumb = (url: string, size = 250) => url.replace("/960px-", `/${size}px-`);
/** A real photograph, or the toy for its kind. Never a stand-in picture. */
export function Photo({ photo, kind = "sight", big, style }: { photo: Picture; kind?: ToyName; big?: boolean; style?: StyleProp<ViewStyle> }) {
  const [broken, setBroken] = useState(false);
  const ground = kind in soft ? soft[kind as Kind] : c.lime;
  return (
    <View style={[{ backgroundColor: ground, alignItems: "center", justifyContent: "center", overflow: "hidden" }, style]}>
      {photo && !broken ? <Image source={{ uri: big ? photo.url : thumb(photo.url, 500) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} cachePolicy="disk" onError={() => setBroken(true)} accessible={false} /> : <Toy name={kind} size={64} />}
    </View>
  );
}
export const Credit = ({ photo, color = "#fff" }: { photo: Picture; color?: string }) =>
  photo ? <T size={12} color={color} accessibilityRole="link" onPress={() => Linking.openURL(photo.credit)} style={{ textDecorationLine: "underline" }}>Photo: Wikimedia Commons</T> : null;
export const Tile = ({ kind, photo, size = 48 }: { kind: Kind; photo?: Picture; size?: number }) => {
  const [broken, setBroken] = useState(false);
  return (
    <View style={{ width: size, height: size, borderRadius: size > 40 ? 16 : 11, overflow: "hidden", backgroundColor: soft[kind], alignItems: "center", justifyContent: "center" }}>
      {photo && !broken ? <Image source={{ uri: thumb(photo.url) }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" onError={() => setBroken(true)} accessible={false} /> : <Toy name={kind} size={size * 0.72} />}
    </View>
  );
};

/** Pip breathes, and looks around while busy. */
export function Pip({ pose = "", size = 120, busy }: { pose?: Pose; size?: number; busy?: boolean }) {
  const calm = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    t.value = withRepeat(withSequence(withTiming(1, { duration: busy ? 750 : 1700 }), withTiming(0, { duration: busy ? 750 : 1700 })), -1);
  }, [busy, calm]);
  const move = useAnimatedStyle(() => ({ transformOrigin: "50% 95%", transform: busy ? [{ rotate: `${t.value * 10 - 5}deg` }, { translateX: t.value * 8 - 4 }] : [{ scaleX: 1 + t.value * 0.025 }, { scaleY: 1 - t.value * 0.025 }] }));
  return <Animated.View style={[{ width: size, height: size }, move]} pointerEvents="none"><Image source={pips[pose]} style={{ width: size, height: size }} accessible={false} /></Animated.View>;
}
/** Pip says something: a welcome, a wait, an apology. */
export const Says = ({ pose, busy, text, children }: { pose?: Pose; busy?: boolean; text?: string; children?: ReactNode }) => (
  <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
    <Pip pose={pose} size={88} busy={busy} />
    <View style={{ flex: 1, marginBottom: 14, padding: 14, borderRadius: 22, borderBottomLeftRadius: 6, backgroundColor: c.well, gap: 4 }}>{text ? <T w={500}>{text}</T> : null}{children}</View>
  </View>
);

export const Faces = ({ names }: { names: string[] }) => (
  <View style={{ flexDirection: "row" }} accessible accessibilityLabel={names.join(", ")}>
    {names.slice(0, 4).map((n, i) => <Face key={i} name={n} i={i} size={34} style={{ marginLeft: i ? -9 : 0, borderWidth: 2, borderColor: "#fff" }} />)}
  </View>
);
const tints: Kind[] = ["sight", "food", "activity", "event"];
export const Face = ({ name, i = 0, size = 42, style }: { name: string; i?: number; size?: number; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: soft[tints[i % 4]], alignItems: "center", justifyContent: "center" }, style]}><T w={700} size={size * 0.4} color={deep[tints[i % 4]]}>{name.slice(0, 1).toUpperCase()}</T></View>
);

export const Ring = ({ value, size = 78, track = c.wellEdge, fill = c.green, children }: { value: number; size?: number; track?: string; fill?: string; children?: ReactNode }) => {
  const r = 44;
  const round = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={[StyleSheet.absoluteFill, { transform: [{ rotate: "-90deg" }] }]}>
        <Circle cx="50" cy="50" r={r} fill="none" stroke={track} strokeWidth="10" />
        {value > 0 && <Circle cx="50" cy="50" r={r} fill="none" stroke={fill} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${round * Math.min(1, value)} ${round}`} />}
      </Svg>
      {children}
    </View>
  );
};
export const Bar = ({ value, track = c.wellEdge, fill = c.green }: { value: number; track?: string; fill?: string }) => (
  <View style={{ height: 14, borderRadius: 9, backgroundColor: track, overflow: "hidden" }}><View style={{ height: 14, minWidth: 14, borderRadius: 9, width: `${Math.min(100, value * 100)}%`, backgroundColor: fill }} /></View>
);

export const Logo = () => (
  <View style={s.row} accessible accessibilityLabel="Waylore">
    <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
      <Text allowFontScaling={false} style={logo}>wayl</Text>
      <Svg width={19} height={24} viewBox="8 0 48 64" style={{ marginBottom: 5, marginHorizontal: -1 }}>
        <Path d="M32 17V9" stroke="#3fa526" strokeWidth={3} strokeLinecap="round" />
        <Path d="M32 11c-1-6-6-9-12-8 0 6 5 9 12 8zM32 9c1-6 6-8 12-7 0 6-5 9-12 7z" fill="#3fa526" />
        <Path d="M32 63c-1.8 0-3-1-4.2-2.7C22.5 53 10.5 46.5 10.5 35.5a21.5 21.5 0 0143 0c0 11-12 17.5-17.3 24.8C35 62 33.8 63 32 63z" fill="#ffd43b" />
        <Ellipse cx={24.5} cy={34} rx={3} ry={4} fill={c.ink} /><Ellipse cx={39.5} cy={34} rx={3} ry={4} fill={c.ink} />
        <Path d="M26 42c3 4.4 9 4.4 12 0" fill="none" stroke={c.ink} strokeWidth={3.2} strokeLinecap="round" />
      </Svg>
      <Text allowFontScaling={false} style={logo}>re</Text>
    </View>
  </View>
);
const logo: TextStyle = { fontFamily: font[800], fontSize: 29, lineHeight: 36, letterSpacing: -1, color: c.ink };

export function Field({ label, right, left, style, ...rest }: TextInputProps & { label: string; left?: ReactNode; right?: ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <View style={[s.row, { minHeight: 56, borderRadius: 20, paddingLeft: 18, paddingRight: 6, backgroundColor: c.well, borderWidth: 3, borderColor: on ? c.ink : c.well }]}>
      {left}
      <TextInput accessibilityLabel={label} placeholderTextColor={c.ink2} maxFontSizeMultiplier={1.3} {...rest} onFocus={() => setOn(true)} onBlur={() => setOn(false)} style={[{ flex: 1, minHeight: 50, fontFamily: font[500], fontSize: 17, color: c.ink }, style]} />
      {right}
    </View>
  );
}
export const Err = ({ text }: { text?: string }) => (text ? <View accessibilityLiveRegion="polite" style={{ backgroundColor: c.rose, borderRadius: 16, padding: 14 }}><T color={c.red}>{text}</T></View> : null);

/** Shimmering stand-in while something loads. */
export function Waiting({ height }: { height: number }) {
  const [o] = useState(() => new Plain.Value(1));
  useEffect(() => {
    const loop = Plain.loop(Plain.sequence([Plain.timing(o, { toValue: 0.45, duration: 700, useNativeDriver: true }), Plain.timing(o, { toValue: 1, duration: 700, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Plain.View accessibilityLabel="Loading" style={{ height, borderRadius: 24, backgroundColor: c.well, opacity: o }} />;
}

/** A sheet over everything, for one short task. */
export function Sheet({ open, onClose, title, footer, follow, children }: { follow?: string; open: boolean; onClose: () => void; title: string; footer?: ReactNode; children: ReactNode }) {
  const inset = useSafeAreaInsets();
  const list = useRef<{ scrollToEnd: (o: { animated: boolean }) => void } | null>(null);
  // When `follow` changes there is something new at the end, which should come into view as it grows.
  const until = useRef(0);
  useEffect(() => void (until.current = follow ? Date.now() + 60_000 : 0), [follow]);
  return (
    <Modal visible={open} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(16,19,15,0.45)" }]} onPress={onClose} />
        <View style={{ maxHeight: "90%", backgroundColor: "#fff", borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingTop: 18 }}>
          <View style={[s.row, s.apart, { paddingHorizontal: 20, paddingBottom: 12 }]}><H2 size={22} style={s.grow}>{title}</H2><Round icon="close" label="Close" onPress={onClose} /></View>
          <ScrollView ref={list as never} onScrollBeginDrag={() => (until.current = 0)} onContentSizeChange={() => Date.now() < until.current && list.current?.scrollToEnd({ animated: true })} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, gap: 18, paddingBottom: footer ? 12 : inset.bottom + 22 }}>{children}</ScrollView>
          {footer && <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: inset.bottom + 14 }}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type Toast = { text: string; action?: { label: string; run: () => void } };
const ToastContext = createContext<(t: Toast) => void>(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null);
  const inset = useSafeAreaInsets();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((t: Toast) => {
    clearTimeout(timer.current);
    setToast({ ...t, id: Date.now() });
    AccessibilityInfo.announceForAccessibility(t.text);
    timer.current = setTimeout(() => setToast(null), 5000);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <Animated.View key={toast.id} entering={SlideInDown.duration(220)} exiting={FadeOut.duration(120)} style={[s.row, shadow, { position: "absolute", left: 14, right: 14, bottom: inset.bottom + 96, minHeight: 52, paddingVertical: 8, paddingLeft: 18, paddingRight: 8, borderRadius: 20, backgroundColor: c.ink, elevation: 30, zIndex: 50 }]}>
          <T w={600} size={15} color="#fff" style={s.grow}>{toast.text}</T>
          {toast.action && <Pressable accessibilityRole="button" onPress={() => { toast.action!.run(); setToast(null); }} style={{ minHeight: 38, justifyContent: "center", paddingHorizontal: 14, borderRadius: 13, backgroundColor: c.lime }}><T w={700} size={15}>{toast.action.label}</T></Pressable>}
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}
