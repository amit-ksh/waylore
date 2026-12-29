import { useEffect, useRef, useState, type ReactNode } from "react";
import { go, levelOf } from "./lib";
import { useSession } from "./session";
import { Icon, Ring, useToast } from "./ui";
import { mapTools } from "./world/tools";
import { setInset, useInset } from "./world/scene";

/** What floats along the top of the map. The camera keeps pins clear of it. */
export function Hud({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const size = new ResizeObserver(() => setInset({ top: el.getBoundingClientRect().bottom }));
    size.observe(el);
    return () => size.disconnect();
  }, []);
  return <header ref={ref} className="hud">{children}</header>;
}

/** Level and XP, always in view on the map. */
export function Level() {
  const session = useSession();
  if (!session.ready) return session.workos ? <button className="btn dark small" style={{ marginLeft: "auto" }} onClick={session.signIn}>Sign in</button> : null;
  const { level, progress } = levelOf(session.points);
  return (
    <button className="level" onClick={() => go("/me")} aria-label={`Level ${level}, ${session.points} XP. Open your passport`}>
      <Ring value={progress} size={42}><strong>{level}</strong></Ring>
      <span>{session.points} XP</span>
    </button>
  );
}

export function MapButtons() {
  const toast = useToast();
  const inset = useInset();
  const [flat, setFlat] = useState(false);
  return (
    <div className="tools" style={{ bottom: inset.bottom + 14 }}>
      <button className="round big" aria-pressed={!flat} aria-label={flat ? "Show in 3D" : "Show from above"} onClick={() => setFlat(!(mapTools()?.tilt() ?? !flat))}><Icon name="cube" /></button>
      <button className="round big" aria-label="Show where I am" onClick={async () => { if (!(await mapTools()?.findMe())) toast({ text: "Your location is not available. Check that it is allowed for this site." }); }}><Icon name="target" /></button>
    </div>
  );
}
