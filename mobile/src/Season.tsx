import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import { siteOf } from "../../shared/play";
import { monthName, seasonOf } from "../../shared/season";
import { c, deep, s, soft } from "./theme";
import { H2, Icon, Link, Pill, Quiet, T, Waiting } from "./ui";

/** What a place is like in a month, and the whole year at a glance. Tapping a month goes there. */
export default function Season({ city, month, onMonth }: { city: { key: string; name: string }; month: number; onMonth: (m: number) => void }) {
  const { data } = useQuery(convexQuery(api.seasons.get, { cityKey: city.key }));
  const { mutate } = useMutation({ mutationFn: useConvexMutation(api.seasons.request) });
  const [open, setOpen] = useState(false);
  useEffect(() => mutate({ cityKey: city.key }), [city.key, mutate]);
  if (data?.loading && !data.months) return <Waiting height={150} />;
  if (!data?.months && !data?.notes.length) return null;
  const x = seasonOf(data, month);
  const most = Math.max(1, ...(data.months ?? []).map((m) => m.rainDays));
  return (
    <View style={[s.card, { gap: 12 }]}>
      <View style={{ gap: 3 }}><H2 size={19}>{city.name} in {monthName(month)}</H2>{x.weather ? <Quiet>{x.weather}</Quiet> : null}</View>
      <View style={[s.row, s.wrap, { gap: 7 }]}>
        {x.sky ? <Pill label={x.sky} bg={x.wet ? soft.activity : "#fff"} color={x.wet ? deep.activity : c.ink} /> : null}
        {x.price && <Pill label={x.price} bg={x.good ? c.mint : "#fff"} color={x.good ? c.green : c.ink} />}
        {x.crowd && <Pill label={x.crowd} bg="#fff" />}
      </View>
      {data.months && (
        <View style={{ flexDirection: "row", gap: 2 }}>
          {data.months.map((m, i) => {
            const on = i + 1 === month;
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${monthName(i + 1)}, rain on about ${m.rainDays} days`} accessibilityState={{ selected: on }} onPress={() => onMonth(i + 1)} style={{ flex: 1 }}>
                {/* A new view when chosen: Android keeps the old square outline otherwise. */}
                <View key={on ? "on" : "off"} style={{ alignItems: "center", gap: 4, paddingTop: 7, paddingBottom: 4, borderRadius: 10, backgroundColor: on ? c.ink : "transparent" }}>
                  <View style={{ width: 9, height: 40, borderRadius: 5, overflow: "hidden", justifyContent: "flex-end", backgroundColor: "#fff" }}><View style={{ height: `${Math.max(12, (m.rainDays / most) * 100)}%`, borderRadius: 5, backgroundColor: c.activity }} /></View>
                  <T w={600} size={14} color={on ? "#fff" : c.ink2} maxFontSizeMultiplier={1.1}>{monthName(i + 1, "narrow")}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      {x.does.length > 0 && <T size={14}><T w={700} size={14}>Then:</T> {x.does.map((d) => d.name).join(", ")}</T>}
      {x.better.length > 0 && <Quiet>{x.better.join(". ")}.</Quiet>}
      {x.wet && <View style={[s.row, { gap: 6 }]}><Icon name="check" size={17} /><T size={14} style={s.grow}>Your plan will lean towards places with a roof.</T></View>}
      <Link label={open ? "Hide where this comes from" : "Where this comes from"} onPress={() => setOpen(!open)} style={{ alignSelf: "flex-start" }} />
      {open && (
        <View style={{ gap: 10 }}>
          {[...x.proof, ...x.does].slice(0, 5).map((n) => (
            <View key={n.topic + n.quote}><T size={14}>“{n.quote}”</T><Link label={siteOf(n.url)} onPress={() => Linking.openURL(n.url)} style={{ alignSelf: "flex-start" }} /></View>
          ))}
          <Quiet>Bars show days with rain. Weather is the average of the last three years, from Open-Meteo. Prices are what these pages say, not live fares.</Quiet>
          <Link label="open-meteo.com" onPress={() => Linking.openURL("https://open-meteo.com")} style={{ alignSelf: "flex-start" }} />
        </View>
      )}
    </View>
  );
}
