import type { ReactNode } from "react";
import { useGuide } from "./Guide";
import { away, siteOf } from "./lib";
import { Credit, Icon, Photo, Tile, Toy, deed, kindName, type Kind, type Picture } from "./ui";

export type Spot = { name: string; kind: Kind; photo?: Picture; quote?: string; url?: string; lat?: number; lng?: number };

/** Stays in view when the panel is low, so the name and the next step are always there. */
export function PlaceHead({ place, gap, onClose, main }: { place: Spot; gap: number; onClose: () => void; main?: boolean }) {
  return (
    <div className="row" style={{ gap: 13 }}>
      <Tile kind={place.kind} photo={place.photo} size={62} />
      <div className="grow stack" style={{ gap: 6 }}>
        <h1 style={{ fontSize: 22 }}>{place.name}</h1>
        <div className="row" style={{ gap: 6 }}>
          <span className={`pill ${main ? "dark" : place.kind}`} style={{ minHeight: 26 }}>{main ? "Main quest" : kindName[place.kind]}</span>
          <span className="small quiet clip">{Number.isFinite(gap) ? `${away(gap)} away` : deed[place.kind]}</span>
        </div>
      </div>
      <button type="button" className="round soft" style={{ alignSelf: "flex-start" }} aria-label="Close" onClick={onClose}><Icon name="close" /></button>
    </div>
  );
}

export function PlaceBody({ place, readAt, canAsk, children }: { place: Spot; readAt?: number; canAsk: boolean; children: ReactNode }) {
  const guide = useGuide();
  return (
    <div className="stack" style={{ gap: 16 }}>
      {children}
      <div className={`photo ${place.photo ? "" : "bare"}`} style={{ aspectRatio: place.photo ? "4 / 3" : "5 / 2", justifyContent: "flex-end" }}>
        <Photo photo={place.photo} kind={place.kind} big />
        {place.photo ? <Credit photo={place.photo} /> : <p className="mid" style={{ marginBottom: "auto", maxWidth: "55%" }}>{deed[place.kind]}</p>}
      </div>
      {place.quote && place.url ? (
        <div className="quote">
          <blockquote>“{place.quote}”</blockquote>
          <a className="row small" style={{ gap: 6 }} href={place.url} target="_blank" rel="noreferrer">
            <Icon name="link" /> {siteOf(place.url)}{readAt ? `, read ${new Date(readAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}
          </a>
        </div>
      ) : (
        <p className="row quiet"><Toy name="compass" size={34} /> <span>On the map, but nobody we read has written about it. You could be the first to say.</span></p>
      )}
      {canAsk && <button className="btn soft" onClick={() => guide.open(`What is ${place.name} known for?`)}><Icon name="mic" /> Ask Pip about it</button>}
    </div>
  );
}
