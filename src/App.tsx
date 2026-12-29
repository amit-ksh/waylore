import { useEffect, useState } from "react";
import Explore from "./Explore";
import Join from "./Join";
import Landing from "./Landing";
import Trip from "./Trip";
import Trips from "./Trips";

export default function App({ connected }: { connected: boolean }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const on = () => redraw((n) => n + 1);
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  }, []);

  const [, page = "", id = ""] = location.pathname.split("/");
  if (!page) return <Landing />;
  if (!connected)
    return (
      <main className="shell">
        <div className="glass">
          <h2>No backend connected</h2>
          <p>Run <code>npm run dev</code> so Convex can set <code>VITE_CONVEX_URL</code>.</p>
        </div>
      </main>
    );
  const query = new URLSearchParams(location.search);
  if (page === "explore") return <Explore city={query.get("city") ?? ""} />;
  // "callback" is where WorkOS returns after sign-in.
  if (page === "trips" || page === "callback") return <Trips />;
  if (page === "trip" && id) return <Trip key={id} tripId={id} tab={query.get("tab") ?? "crew"} />;
  if (page === "join" && id) return <Join code={id} />;
  return <Landing />;
}
