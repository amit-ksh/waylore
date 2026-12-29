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

export const Logo = () => (
  <span className="row mid" style={{ gap: 8, fontSize: 19, letterSpacing: "-0.03em" }}>
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 31s11-9.5 11-18A11 11 0 105 13c0 8.5 11 18 11 18z" fill="#2f7a50" />
      <path d="M8 17l5-7 3 4 3-5 5 8z" fill="#fff" />
      <circle cx="21.5" cy="8" r="2.3" fill="#fbd437" />
    </svg>
    waylore
  </span>
);

/** Contour lines: the backdrop wherever there is no photograph. */
export const Contours = () => (
  <svg className="contours" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {[1, 0.82, 0.66, 0.5, 0.36, 0.22].map((s) => (
      <path key={s} vectorEffect="non-scaling-stroke" transform={`translate(${250 - 250 * s} ${140 - 140 * s}) scale(${s})`} d="M-60 160C-40 20 80-60 210-40S470 20 480 150 400 360 250 350 -80 300-60 160z" />
    ))}
    {[1, 0.7, 0.42].map((s) => (
      <path key={`b${s}`} vectorEffect="non-scaling-stroke" transform={`translate(${60 - 60 * s} ${260 - 260 * s}) scale(${s})`} d="M-40 260C-30 190 40 170 90 200s70 100 10 130-150 0-140-70z" />
    ))}
  </svg>
);

export type Picture = { url: string; credit: string } | undefined;

/** A real photograph, or contour lines when there is none. Never a stand-in picture. */
export function Photo({ photo, big, eager }: { photo: Picture; big?: boolean; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!photo || broken) return <Contours />;
  return <img src={big ? photo.url : photo.url.replace("/960px-", "/500px-")} alt="" loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setBroken(true)} />;
}

export const Credit = ({ photo }: { photo: Picture }) =>
  photo ? (
    <a className="credit" href={photo.credit} target="_blank" rel="noreferrer">
      Photo: Wikimedia Commons
    </a>
  ) : null;

export type Kind = Doc<"places">["kind"];
export const kindName: Record<Kind, string> = { sight: "Sight", food: "Food", activity: "Activity", event: "Event" };

export const Tile = ({ kind, photo }: { kind: Kind; photo?: Picture }) => (
  <span className={`tile ${kind}`}>{photo ? <Photo photo={photo} /> : <Icon name={kind} />}</span>
);

export const Faces = ({ names, ground }: { names: string[]; ground?: string }) => (
  <span className="faces" style={ground ? ({ "--faces": ground } as React.CSSProperties) : undefined} role="img" aria-label={names.join(", ")}>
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
