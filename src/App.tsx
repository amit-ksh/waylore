import { lazy, Suspense, useEffect, useState } from "react";
import { Dock } from "./Dock";
import { GuideProvider } from "./Guide";
import Home from "./Home";
import { ToastProvider } from "./ui";

// Loaded when opened, so the first screen stays quick.
const Explore = lazy(() => import("./Explore"));
const Trips = lazy(() => import("./Trips"));
const Trip = lazy(() => import("./Trip"));
const Join = lazy(() => import("./Join"));

export default function App({ connected }: { connected: boolean }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const on = () => redraw((n) => n + 1);
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  }, []);

  if (!connected)
    return (
      <main className="page">
        <div className="card" style={{ marginTop: 40 }}>
          <h1 style={{ fontSize: 24 }}>No backend connected</h1>
          <p>Run <code>npm run dev</code> so Convex can set <code>VITE_CONVEX_URL</code>.</p>
        </div>
      </main>
    );

  const [, page = "", id = ""] = location.pathname.split("/");
  const query = new URLSearchParams(location.search);
  return (
    <ToastProvider>
      <GuideProvider>
        <div className="app">
          <Suspense fallback={<main className="page"><div className="waiting" style={{ height: 320, marginTop: 24 }} /></main>}>
            {page === "explore" ? (
              <Explore key={query.get("city") ?? ""} city={query.get("city") ?? ""} />
            ) : page === "trip" && id ? (
              <Trip key={id} tripId={id} tab={query.get("tab") ?? ""} />
            ) : page === "join" && id ? (
              <Join code={id} />
            ) : page === "trips" || page === "callback" ? (
              <Trips />
            ) : (
              <Home />
            )}
          </Suspense>
          <Dock page={page} />
        </div>
      </GuideProvider>
    </ToastProvider>
  );
}
