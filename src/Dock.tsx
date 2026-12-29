import { useState } from "react";
import { useGuide } from "./Guide";
import { go, rankOf } from "./lib";
import { useSession } from "./session";
import { Icon, Ring, Sheet } from "./ui";

export function Dock({ page }: { page: string }) {
  const session = useSession();
  const guide = useGuide();
  const [you, setYou] = useState(false);
  const at = (...pages: string[]) => (pages.includes(page) ? "page" : undefined);
  return (
    <>
      <nav className="dock" aria-label="Main">
        <button onClick={() => go("/")} aria-current={at("")} aria-label="Home"><Icon name="home" /></button>
        <button onClick={() => go("/explore")} aria-current={at("explore")} aria-label="Explore"><Icon name="compass" /></button>
        <button className="ask" onClick={() => guide.open()} aria-label="Ask the guide"><Icon name="mic" /></button>
        <button onClick={() => go("/trips")} aria-current={at("trips", "trip", "join", "callback")} aria-label="Your trips"><Icon name="trips" /></button>
        <button onClick={() => setYou(true)} aria-label="You">
          <span className="face">{(session.name || "?").slice(0, 1).toUpperCase()}</span>
        </button>
      </nav>
      <You open={you} onClose={() => setYou(false)} />
    </>
  );
}

function You({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useSession();
  const rank = rankOf(session.points);
  return (
    <Sheet open={open} onClose={onClose} title={session.ready ? "You" : "Sign in"}>
      {session.ready ? (
        <>
          <div className="row" style={{ gap: 20 }}>
            <Ring value={rank.progress}><strong>{session.points}</strong><span className="small quiet">points</span></Ring>
            <div>
              <h3>{rank.name}</h3>
              <p className="quiet">{rank.next ? `${rank.next.left} more points to ${rank.next.name}` : "The highest rank there is"}</p>
            </div>
          </div>
          <form
            className="label"
            onSubmit={(e) => {
              e.preventDefault();
              session.rename(String(new FormData(e.currentTarget).get("name")));
              onClose();
            }}
          >
            <label htmlFor="your-name">Your name, as your crew sees it</label>
            <span className="field flat">
              <input id="your-name" name="name" defaultValue={session.name} maxLength={40} required autoComplete="given-name" />
              <button className="btn small">Save</button>
            </span>
          </form>
          {session.workos ? (
            <button className="btn soft full" onClick={session.signOut}>Sign out</button>
          ) : (
            <p className="small quiet">Your trips are kept with this browser. Clearing its data removes your access to them.</p>
          )}
        </>
      ) : (
        <>
          <p className="quiet">Sign in to plan trips, invite people and check in. Looking around needs no account.</p>
          <button className="btn full" onClick={session.signIn}>Sign in</button>
        </>
      )}
    </Sheet>
  );
}
