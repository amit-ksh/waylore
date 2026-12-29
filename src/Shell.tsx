import type { ReactNode } from "react";
import { go } from "./lib";
import { useSession } from "./session";
import { Icon, Logo } from "./ui";

export default function Shell({ active, header, children }: { active: "explore" | "trips"; header?: ReactNode; children: ReactNode }) {
  const session = useSession();
  return (
    <div className="shell app">
      <header className="top">
        <button className="plain" onClick={() => go("/")} aria-label="Waylore home">
          <Logo />
        </button>
        {header}
        {session.ready ? (
          <button className="btn soft" onClick={() => go("/trips")}>{session.name}</button>
        ) : session.workos ? (
          <button className="btn dark" onClick={session.signIn}>Sign in</button>
        ) : (
          <span />
        )}
      </header>
      <main>{children}</main>
      <nav className="dock fixed" aria-label="Main">
        <button onClick={() => go("/")} aria-label="Home"><Icon name="home" /></button>
        <button className={active === "explore" ? "on" : ""} onClick={() => go("/explore")} aria-label="Explore"><Icon name="compass" /></button>
        <button className={active === "trips" ? "on" : ""} onClick={() => go("/trips")} aria-label="My trips"><Icon name="flag" /></button>
      </nav>
    </div>
  );
}

export function SignInNeeded() {
  const session = useSession();
  return (
    <div className="glass empty">
      {session.workos ? (
        <>
          <p>Sign in to plan, save and check in.</p>
          <button className="btn" onClick={session.signIn}>Sign in</button>
        </>
      ) : (
        <p>Getting things ready…</p>
      )}
    </div>
  );
}
