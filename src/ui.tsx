import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Doc } from "../convex/_generated/dataModel";
import { paths, type IconName } from "../shared/icons";
import type { ToyName } from "../shared/play";

export type { IconName } from "../shared/icons";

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
export { deed, kindName } from "../shared/play";

export type { ToyName } from "../shared/play";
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
