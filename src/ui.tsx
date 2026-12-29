import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Doc } from "../convex/_generated/dataModel";

const paths = {
  home: "M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z",
  compass: "M12 21a9 9 0 100-18 9 9 0 000 18zM15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z",
  mic: "M9 6.5a3 3 0 016 0v5a3 3 0 01-6 0zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3",
  trips: "M4 9.5h16M7.5 3.5v3M16.5 3.5v3M6 5h12a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2z",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  arrow: "M7 17L17 7M9 7h8v8",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  heart: "M12 20s-8-5-8-11a4.4 4.4 0 018-2.6A4.4 4.4 0 0120 9c0 6-8 11-8 11z",
  sight: "M4 20h16M6 20V10M10 20V10M14 20V10M18 20V10M4 10l8-6 8 6z",
  food: "M7 3v7a2 2 0 002 2v9M5 3v5M9 3v5M17 3c-2 1-3 3.5-3 6.5 0 2 1 3 3 3zM17 12.5V21",
  activity: "M12 21v-7M12 14c-4 0-6-2.5-6-5.5S8.5 3 12 3s6 2.5 6 5.5-2 5.5-6 5.5z",
  event: "M12 3l2.5 5.6 6 .6-4.5 4 1.3 6L12 16l-5.3 3.2 1.3-6-4.5-4 6-.6z",
  pin: "M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  link: "M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1",
  share: "M12 15V4M8 7.5L12 4l4 3.5M5 12v6a2 2 0 002 2h10a2 2 0 002-2v-6",
  camera: "M4 8.5h3.5L9.5 5.5h5l2 3H20V19H4zM12 16.5a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3",
  people: "M9 11.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.5 2.5-5.5 6-5.5s6 2 6 5.5M16 5a3.5 3.5 0 010 6.5M18 15c2 .8 3 2.5 3 5",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  route: "M6 19a2 2 0 100-4 2 2 0 000 4zM18 9a2 2 0 100-4 2 2 0 000 4zM8 17h7a3.5 3.5 0 000-7H9a3.5 3.5 0 010-7h7",
  send: "M5 12h14M13 6l6 6-6 6",
  globe: "M12 21a9 9 0 100-18 9 9 0 000 18zM3.5 9.5h17M3.5 14.5h17M12 3c-5 5.5-5 12.5 0 18M12 3c5 5.5 5 12.5 0 18",
  cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5",
  target: "M12 19a7 7 0 100-14 7 7 0 000 14zM12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M12 13.2a1.2 1.2 0 100-2.4 1.2 1.2 0 000 2.4z",
  walk: "M13 5.5a1.7 1.7 0 100-3.4 1.7 1.7 0 000 3.4zM9.5 21l2-6-2.5-3 1.5-5 3 .5 1.5 3 3 1.2M11.5 15l3 2 1 4M7 12l1.5-3.5",
  bicycle: "M5.5 18.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM18.5 18.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM5.5 15l4-7h5l4 7M9.5 8l3 7h-7M14.5 8l-1-2.5h2.5",
  drive: "M4 16.5V12l2-5.5h12l2 5.5v4.5zM4 12h16M6.5 16.5V19M17.5 16.5V19M7.5 14.3h.01M16.5 14.3h.01",
  passport: "M6 3h11a1.5 1.5 0 011.5 1.5v15A1.5 1.5 0 0117 21H6zM12.2 13a3 3 0 100-6 3 3 0 000 6zM9.5 17h5.5",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11",
  mute: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  save: "M12 4v11M7.5 11L12 15.5l4.5-4.5M5 19.5h14",
  flag: "M6 21V4M6 5c4-2.5 7 2 12 0v8c-5 2-8-2.5-12 0",
  bolt: "M13 3L5.5 13.5H11L10 21l7.5-10.5H12z",
  up: "M6 14.5l6-6 6 6",
  down: "M6 9.5l6 6 6-6",
  turnLeft: "M19 19v-6a4 4 0 00-4-4H5M9 5L5 9l4 4",
  turnRight: "M5 19v-6a4 4 0 014-4h10M15 5l4 4-4 4",
  ahead: "M12 20V4M6 10l6-6 6 6",
} as const;
export type IconName = keyof typeof paths;

export const Icon = ({ name, full }: { name: IconName; full?: boolean }) => (
  <svg className={`icon ${full ? "full" : ""}`} viewBox="0 0 24 24" aria-hidden="true" style={name === "more" ? { strokeWidth: 3.4 } : undefined}>
    <path d={paths[name]} />
  </svg>
);

export function Round({ icon, label, tone = "", full, ...rest }: { icon: IconName; label: string; tone?: string; full?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`round ${tone}`} aria-label={label} {...rest}>
      <Icon name={icon} full={full} />
    </button>
  );
}

/** The name, with Pip standing in for the o. */
export const Logo = () => (
  <span className="logo" role="img" aria-label="Waylore">
    wayl
    <svg viewBox="8 0 48 64" aria-hidden="true">
    <path d="M32 17V9" stroke="#3fa526" strokeWidth="3" strokeLinecap="round"/>
    <path d="M32 11c-1-6-6-9-12-8 0 6 5 9 12 8zM32 9c1-6 6-8 12-7 0 6-5 9-12 7z" fill="#3fa526"/>
    <path d="M32 63c-1.8 0-3-1-4.2-2.7C22.5 53 10.5 46.5 10.5 35.5a21.5 21.5 0 0143 0c0 11-12 17.5-17.3 24.8C35 62 33.8 63 32 63z" fill="#ffd43b"/>
    <ellipse cx="24.5" cy="34" rx="3" ry="4" fill="#10130f"/>
    <ellipse cx="39.5" cy="34" rx="3" ry="4" fill="#10130f"/>
    <path d="M26 42c3 4.4 9 4.4 12 0" fill="none" stroke="#10130f" strokeWidth="3.2" strokeLinecap="round"/>
    </svg>
    re
  </span>
);

export type Picture = { url: string; credit: string } | undefined;

/** Wikimedia keeps ready-made sizes, so small pins do not fetch large pictures. */
export const thumb = (url: string, size = 250) => url.replace("/960px-", `/${size}px-`);

export type Kind = Doc<"places">["kind"];
export const kindName: Record<Kind, string> = { sight: "Sight", food: "Food", activity: "Activity", event: "Event" };
/** What the quest asks of you. Said by us, so it promises nothing about the place. */
export const deed: Record<Kind, string> = { sight: "Go and see it", food: "Taste something here", activity: "Give it a go", event: "Be there" };

export type ToyName = Kind | "coin" | "flag" | "chest" | "compass" | "suitcase" | "flame";
export const Toy = ({ name, size = 40 }: { name: ToyName; size?: number }) => <img className="toy" src={`/toys/${name}.webp`} width={size} height={size} alt="" draggable={false} />;

/** A real photograph, or the toy for its kind. Never a stand-in picture. */
export function Photo({ photo, kind = "sight", big, eager }: { photo: Picture; kind?: ToyName; big?: boolean; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!photo || broken) return <span className={`nophoto ${kind}`}><Toy name={kind} size={96} /></span>;
  return <img className="shot-img" src={big ? photo.url : thumb(photo.url, 500)} alt="" loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setBroken(true)} />;
}

export const Credit = ({ photo }: { photo: Picture }) =>
  photo ? (
    <a className="credit" href={photo.credit} target="_blank" rel="noreferrer">
      Photo: Wikimedia Commons
    </a>
  ) : null;

export const Tile = ({ kind, photo, size = 48 }: { kind: Kind; photo?: Picture; size?: number }) => {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`tile ${kind}`} style={{ width: size, height: size }}>
      {photo && !broken ? <img src={thumb(photo.url)} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} /> : <Toy name={kind} size={size * 0.72} />}
    </span>
  );
};

export type Pose = "" | "wave" | "cheer" | "think" | "search" | "walk" | "sleep" | "oops";
/** Pip, the map pin who came to life. Decoration only: the words beside Pip carry the meaning. */
export const Pip = ({ pose = "", size = 120, busy }: { pose?: Pose; size?: number; busy?: boolean }) => (
  <img className={`pip ${busy ? "busy" : ""}`} src={`/toys/pip${pose ? `-${pose}` : ""}.webp`} width={size} height={size} alt="" draggable={false} />
);

/** Pip says something: a welcome, a wait, an apology. */
export const Says = ({ pose, busy, children }: { pose?: Pose; busy?: boolean; children: ReactNode }) => (
  <div className="says">
    <Pip pose={pose} size={92} busy={busy} />
    <div className="bubble">{children}</div>
  </div>
);

export const Xp = ({ n, tone = "" }: { n: number; tone?: string }) => (
  <span className={`xp ${tone}`}><Toy name="coin" size={18} /> {n} XP</span>
);

export const Faces = ({ names }: { names: string[] }) => (
  <span className="faces" role="img" aria-label={names.join(", ")}>
    {names.slice(0, 5).map((n, i) => (
      <span key={i} className="face">{n.slice(0, 1).toUpperCase()}</span>
    ))}
  </span>
);

export function Ring({ value, size, children }: { value: number; size?: number; children: ReactNode }) {
  return (
    <span className="ring" style={size ? ({ "--size": `${size}px` } as React.CSSProperties) : undefined}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" />
        <motion.circle className="fill" cx="50" cy="50" r="44" initial={{ pathLength: 0 }} animate={{ pathLength: value }} transition={{ duration: 0.9, ease: "easeOut" }} style={{ opacity: value ? 1 : 0 }} />
      </svg>
      <span>{children}</span>
    </span>
  );
}

/** A native dialog, so focus, Escape and the page behind are handled by the browser. */
export function Sheet({ open, onClose, title, bare, children }: { open: boolean; onClose: () => void; title: string; bare?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      {open && (
        <div className="sheet-in">
          {bare ? (
            <h2 id={id} className="sr">{title}</h2>
          ) : (
            <div className="row apart">
              <h2 id={id}>{title}</h2>
              <Round icon="close" label="Close" tone="soft" onClick={onClose} />
            </div>
          )}
          {children}
        </div>
      )}
    </dialog>
  );
}

type Toast = { text: string; action?: { label: string; run: () => void } };
const ToastContext = createContext<(t: Toast) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null);
  const show = useCallback((t: Toast) => setToast({ ...t, id: Date.now() }), []);
  useEffect(() => {
    const clear = () => setToast(null);
    addEventListener("popstate", clear);
    return () => removeEventListener("popstate", clear);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status">
        <AnimatePresence mode="wait">
          {toast && (
            <motion.div key={toast.id} className="toast" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
              <span>{toast.text}</span>
              {toast.action && (
                <button
                  onClick={() => {
                    toast.action!.run();
                    setToast(null);
                  }}
                >
                  {toast.action.label}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
