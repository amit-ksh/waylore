import { StyleSheet } from "react-native";

// The same system as the website's src/theme.css: lime for the next step, ink for the frame, a colour for each kind.
export const c = {
  lime: "#d7f64a", limeEdge: "#9fbf1d", ink: "#10130f", ink2: "#555e50", card: "#ffffff", well: "#f2f4ec", wellEdge: "#dde1d2", line: "rgba(16,19,15,0.09)",
  green: "#0f7a4d", mint: "#d5f5e2", sun: "#ffd43b", red: "#b3261e", rose: "#ffe3de", sand: "#fff6d2",
  sight: "#7a55f5", food: "#ff7a2f", activity: "#2f9bff", event: "#ff4f86",
};
export const soft = { sight: "#ece6ff", food: "#ffe9d8", activity: "#dceeff", event: "#ffe1ea" };
export const deep = { sight: "#4f2bc9", food: "#a43d00", activity: "#0b57a8", event: "#ad0f4b" };
export const font = { 500: "Gabarito_500Medium", 600: "Gabarito_600SemiBold", 700: "Gabarito_700Bold", 800: "Gabarito_800ExtraBold" } as const;
export const shadow = { shadowColor: "#18200c", shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 7 };

/** Room the dock takes at the bottom of the screen. */
export const DOCK = 84;

export const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  apart: { justifyContent: "space-between" },
  wrap: { flexWrap: "wrap" },
  grow: { flex: 1, minWidth: 0 },
  card: { backgroundColor: c.well, borderRadius: 24, padding: 16 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c.well },
});
