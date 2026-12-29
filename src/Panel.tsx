import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { Icon, Pip, type Pose } from "./ui";
import { setInset } from "./world/scene";

export type Snap = "peek" | "half" | "full";
const WIDE = 900;
/** Room the dock takes below a panel on a phone. */
const DOCK = 92;

export function useWide() {
  const [wide, setWide] = useState(innerWidth >= WIDE);
  useEffect(() => {
    const on = () => setWide(innerWidth >= WIDE);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return wide;
}

/**
 * Everything that is not the map sits in one panel over it. On a phone it is pulled up and down by hand;
 * on a wide screen it stands at the side. `peek` is how much shows above the dock when it is lowest.
 */
export function Panel({ label, head, snap = "half", onSnap, peek = 190, fit, dock = true, scrollKey, pip, children }: { label: string; pip?: Pose; head?: ReactNode; snap?: Snap; onSnap?: (s: Snap) => void; peek?: number; fit?: boolean; dock?: boolean; scrollKey?: string; children: ReactNode }) {
  const wide = useWide();
  const calm = useReducedMotion();
  const [tall, setTall] = useState(innerHeight);
  const root = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const under = dock ? DOCK : 0;
  const full = tall - 64;
  const heights = { peek: Math.min(full, peek + under), half: Math.min(full, Math.max(peek + under, Math.round(tall * 0.62))), full };
  const y = useMotionValue(full);
  const live = useRef({ heights, snap, full });
  live.current = { heights, snap, full };

  useEffect(() => {
    const on = () => setTall(innerHeight);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);

  // Tell the map how much of it is covered.
  useEffect(() => {
    const el = root.current!;
    if (wide) {
      const left = el.getBoundingClientRect().right;
      return setInset({ left, bottom: 0 });
    }
    if (!fit) return setInset({ left: 0, bottom: Math.min(heights[snap], heights.half) });
    const size = new ResizeObserver(() => setInset({ left: 0, bottom: innerHeight - el.getBoundingClientRect().top }));
    size.observe(el);
    return () => size.disconnect();
  }, [wide, fit, snap, heights.peek, heights.half, tall]);

  useEffect(() => {
    if (wide || fit) return;
    const to = full - heights[snap];
    const move = animate(y, to, calm ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 38 });
    return () => move.stop();
  }, [snap, wide, fit, full, heights.peek, heights.half, calm]);

  useEffect(() => void body.current?.scrollTo(0, 0), [scrollKey]);

  // Dragging by hand. Sideways swipes belong to the card rows, and a full panel scrolls until it reaches its top.
  useEffect(() => {
    const el = root.current!;
    if (wide || fit || !onSnap) return;
    let x0 = 0, y0 = 0, from = 0, mode: "" | "drag" | "leave" = "", lastY = 0, lastT = 0, speed = 0;
    const start = (e: TouchEvent) => {
      x0 = e.touches[0].clientX;
      y0 = lastY = e.touches[0].clientY;
      lastT = e.timeStamp;
      from = y.get();
      speed = 0;
      mode = (e.target as Element).closest("input, textarea") ? "leave" : "";
    };
    const move = (e: TouchEvent) => {
      if (mode === "leave" || e.touches.length > 1) return;
      const dx = e.touches[0].clientX - x0;
      const dy = e.touches[0].clientY - y0;
      if (!mode) {
        if (Math.hypot(dx, dy) < 6) return;
        const inBody = body.current?.contains(e.target as Node);
        const scrolls = live.current.snap === "full" && inBody && (dy < 0 || body.current!.scrollTop > 0);
        mode = Math.abs(dx) > Math.abs(dy) || scrolls ? "leave" : "drag";
        if (mode === "leave") return;
      }
      e.preventDefault();
      const gap = e.timeStamp - lastT;
      if (gap > 0) speed = (e.touches[0].clientY - lastY) / gap;
      lastY = e.touches[0].clientY;
      lastT = e.timeStamp;
      const { heights: h, full: f } = live.current;
      y.set(Math.max(-12, Math.min(f - h.peek + 24, from + dy)));
    };
    const end = () => {
      if (mode !== "drag") return;
      mode = "";
      const { heights: h, full: f, snap: was } = live.current;
      const aim = f - y.get() - speed * 160;
      const order: Snap[] = ["peek", "half", "full"];
      const next = order.reduce((a, b) => (Math.abs(h[b] - aim) < Math.abs(h[a] - aim) ? b : a));
      if (next === was) animate(y, f - h[was], { type: "spring", stiffness: 380, damping: 38 });
      else onSnap(next);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [wide, fit, Boolean(onSnap)]);

  const sliding = !wide && !fit;
  const hidden = sliding ? full - heights[snap] : 0;
  return (
    <motion.main ref={root} className={`panel ${fit ? (wide ? "snug" : "fit") : ""} ${dock ? "" : "low"} ${pip === undefined ? "" : "with-pip"}`} aria-label={label} style={sliding ? { y, height: full } : undefined} data-snap={sliding ? snap : undefined}>
      {pip !== undefined && <span className="panel-pip"><Pip pose={pip} size={118} /></span>}
      {sliding && onSnap && (
        <button type="button" className="grip" aria-label={snap === "peek" ? "Show more" : "Show the map"} onClick={() => onSnap(snap === "peek" ? "half" : "peek")}><span /></button>
      )}
      {head && <div className="panel-head">{head}</div>}
      <div ref={body} className="panel-body" style={sliding ? { paddingBottom: hidden + under + 24, overflowY: snap === "full" ? "auto" : "hidden" } : undefined}
        // Moving through the panel by keyboard opens it, so the focused item is never off screen.
        onFocus={(e) => sliding && onSnap && snap !== "full" && e.target.matches(":focus-visible") && e.target.getBoundingClientRect().bottom > innerHeight - under && onSnap("full")}>
        {children}
      </div>
      {sliding && dock && <span className="panel-foot" style={{ bottom: hidden }} aria-hidden="true" />}
    </motion.main>
  );
}

export const PanelTitle = ({ title, back, onBack, children }: { title: string; back?: string; onBack?: () => void; children?: ReactNode }) => (
  <div className="row apart">
    <div className="row grow">
      {onBack && <button type="button" className="round soft" aria-label={back ?? "Back"} onClick={onBack}><Icon name="back" /></button>}
      <h1 className="clip">{title}</h1>
    </div>
    {children}
  </div>
);
