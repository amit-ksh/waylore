import { useState } from "react";
import { Pressable, View } from "react-native";
import { datesText, isoDay } from "../../shared/play";
import { nextTime } from "../../shared/season";
import Season from "./Season";
import { c, s } from "./theme";
import { Btn, H2, Round, Sheet, T } from "./ui";

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
// 1 January 2024 was a Monday.
const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "short" }));

/** Pick a first and last day. The first tap starts a range, the second ends it. */
export function DatesSheet({ open, onClose, onPick, start = "", end = "", action, busy, city }: { city?: { key: string; name: string }; open: boolean; onClose: () => void; onPick: (start: string, end: string) => void; start?: string; end?: string; action: string; busy?: boolean }) {
  const today = isoDay();
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const [month, setMonth] = useState(() => new Date(`${(start || today).slice(0, 7)}-01T00:00:00`));
  const y = month.getFullYear();
  const m = month.getMonth();
  const blanks = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const last = to || from;
  const pick = (d: string) => {
    if (!from || to || d < from) {
      setFrom(d);
      setTo("");
    } else setTo(d);
  };
  const cells = [...Array.from({ length: blanks }, () => 0), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  return (
    <Sheet open={open} onClose={onClose} title="When are you going?" footer={<Btn label={from ? `${action} · ${datesText(from, last)}` : "Pick your first day"} disabled={!from || busy} onPress={() => onPick(from, last)} />}>
      {city && <Season city={city} month={m + 1} onMonth={(n) => setMonth(nextTime(n))} />}
      <View style={[s.row, s.apart]}>
        <Round icon="back" label="Previous month" disabled={iso(y, m, 1) <= today} onPress={() => setMonth(new Date(y, m - 1, 1))} />
        <H2 size={18}>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</H2>
        <Round icon="next" label="Next month" onPress={() => setMonth(new Date(y, m + 1, 1))} />
      </View>
      <View>
        <View style={{ flexDirection: "row" }}>{weekdays.map((d) => <T key={d} size={13} color={c.ink2} maxFontSizeMultiplier={1.1} style={{ flex: 1, textAlign: "center", paddingVertical: 6 }}>{d}</T>)}</View>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: "row", marginBottom: 4 }}>
            {cells.slice(w * 7, w * 7 + 7).map((n, i) => {
              if (!n) return <View key={i} style={{ flex: 1, height: 44 }} />;
              const d = iso(y, m, n);
              const edge = d === from || (d === last && Boolean(from));
              const inside = Boolean(from) && last !== from && d >= from && d <= last;
              const past = d < today;
              return (
                <Pressable key={i} accessibilityRole="button" accessibilityLabel={new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} accessibilityState={{ selected: edge, disabled: past }} disabled={past} onPress={() => pick(d)} style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}>
                  {inside && <View style={{ position: "absolute", top: 0, bottom: 0, left: d === from ? "50%" : 0, right: d === last ? "50%" : 0, backgroundColor: "#f0fbbf" }} />}
                  {/* A new view when chosen: Android keeps the old square outline otherwise. */}
                  <View key={edge ? "chosen" : "plain"} style={{ width: 42, height: 42, borderRadius: 21, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: edge ? c.ink : "transparent" }}><T w={600} color={edge ? c.lime : past ? "#a9b0a2" : c.ink} maxFontSizeMultiplier={1.1}>{n}</T></View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </Sheet>
  );
}
