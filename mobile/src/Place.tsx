import { Linking, View } from "react-native";
import type { ReactNode } from "react";
import { away, deed, kindName, siteOf, type Kind } from "../../shared/play";
import { useGuide } from "./Guide";
import { c, s } from "./theme";
import { Btn, Credit, H1, KindPill, Link, Photo, Pill, Quiet, Round, T, Tile, Toy, type Picture } from "./ui";

export type Spot = { name: string; kind: Kind; photo?: Picture; quote?: string; url?: string; lat?: number; lng?: number };

export const Quote = ({ quote, url, note, children }: { quote: string; url: string; note?: string; children?: ReactNode }) => (
  <View style={{ gap: 10, padding: 17, borderRadius: 24, backgroundColor: c.sand }}>
    <T w={500}>“{quote}”</T>
    <View style={[s.row, s.wrap, s.apart]}><Link icon="link" label={`${siteOf(url)}${note ?? ""}`} onPress={() => Linking.openURL(url)} />{children}</View>
  </View>
);
/** Stays in view when the panel is low, so the name and the next step are always there. */
export const PlaceHead = ({ place, gap, onClose, main }: { place: Spot; gap: number; onClose: () => void; main?: boolean }) => (
  <View style={[s.row, { gap: 13, alignItems: "flex-start" }]}>
    <Tile kind={place.kind} photo={place.photo} size={62} />
    <View style={[s.grow, { gap: 6 }]}>
      <H1 size={22} numberOfLines={2}>{place.name}</H1>
      <View style={[s.row, { gap: 8 }]}>{main ? <Pill label="Main quest" bg={c.ink} color="#fff" /> : <KindPill kind={place.kind} label={kindName[place.kind]} />}<Quiet numberOfLines={1} style={s.grow}>{Number.isFinite(gap) ? `${away(gap)} away` : deed[place.kind]}</Quiet></View>
    </View>
    <Round icon="close" label="Close" onPress={onClose} />
  </View>
);
export function PlaceBody({ place, readAt, canAsk, children }: { place: Spot; readAt?: number; canAsk: boolean; children: ReactNode }) {
  const guide = useGuide();
  return (
    <View style={{ gap: 16 }}>
      {children}
      {place.photo ? (
        <View style={{ borderRadius: 24, overflow: "hidden", aspectRatio: 4 / 3 }}>
          <Photo photo={place.photo} kind={place.kind} big style={{ flex: 1 }} />
          <View style={{ position: "absolute", left: 10, bottom: 10, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, backgroundColor: "rgba(10,14,6,0.6)" }}><Credit photo={place.photo} /></View>
        </View>
      ) : (
        <View style={[s.row, s.card, { justifyContent: "space-between", minHeight: 120 }]}><T w={700} size={18} style={s.grow}>{deed[place.kind]}</T><Toy name={place.kind} size={96} /></View>
      )}
      {place.quote && place.url ? <Quote quote={place.quote} url={place.url} note={readAt ? `, read ${new Date(readAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""} /> : <View style={s.row}><Toy name="compass" size={34} /><Quiet size={15} style={s.grow}>On the map, but nobody we read has written about it. You could be the first to say.</Quiet></View>}
      {canAsk && <Btn tone="soft" icon="mic" label="Ask Pip about it" onPress={() => guide.open(`What is ${place.name} known for?`)} />}
    </View>
  );
}
