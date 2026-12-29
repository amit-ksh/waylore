import { useEffect, useState } from "react";
import Landing from "./Landing";
import Explore from "./Explore";

export function go(path: string) {
  history.pushState(null, "", path);
  dispatchEvent(new PopStateEvent("popstate"));
  scrollTo(0, 0);
}

export default function App({ connected }: { connected: boolean }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const on = () => redraw((n) => n + 1);
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  }, []);

  if (location.pathname !== "/explore") return <Landing />;
  if (!connected)
    return (
      <main className="shell">
        <div className="card">
          <h2>No backend connected</h2>
          <p>
            Run <code>npm run dev</code> so Convex can set <code>VITE_CONVEX_URL</code>.
          </p>
        </div>
      </main>
    );
  return <Explore city={new URLSearchParams(location.search).get("city") ?? ""} />;
}
