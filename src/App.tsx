import { lazy, Suspense, useEffect, useState } from "react";
import { Dock } from "./Dock";
import { GuideProvider } from "./Guide";
import Home from "./Home";
import { followIfAllowed } from "./world/location";
import { Panel } from "./Panel";
import { Later } from "./Later";
import { Says, ToastProvider } from "./ui";
import { Beacon } from "./world/crew";

// The map and each screen load when needed, so the first paint stays quick.
const WorldMap = lazy(() => import("./world/WorldMap"));
const City = lazy(() => import("./City"));
const Trips = lazy(() => import("./Trips"));
const Trip = lazy(() => import("./Trip"));
const Join = lazy(() => import("./Join"));
const Me = lazy(() => import("./Me"));

export default function App({ connected }: { connected: boolean }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const on = () => redraw((n) => n + 1);
    addEventListener("popstate", on);
    void followIfAllowed();
    return () => removeEventListener("popstate", on);
  }, []);

  if (!connected)
    return (
      <Panel label="Not connected" fit dock={false}>
        <Says pose="oops"><h1>No backend connected</h1><p>Run <code>npm run dev</code> so Convex can set <code>VITE_CONVEX_URL</code>.</p></Says>
      </Panel>
    );

  const [, page = "", id = ""] = location.pathname.split("/");
  const query = new URLSearchParams(location.search);
  const city = query.get("city") ?? "";
  const travelling = page === "trip" && Boolean(query.get("go"));
  return (
    <ToastProvider>
      <GuideProvider>
        <Suspense fallback={<div className="world space" />}><WorldMap /></Suspense>
        <Suspense fallback={<Panel label="Loading" fit><div className="waiting" style={{ height: 150 }} /></Panel>}>
          {page === "explore" && city ? (
            <City key={city} name={city} />
          ) : page === "trip" && id ? (
            <Trip key={id} tripId={id} tab={query.get("tab") ?? ""} going={query.get("go") ?? ""} />
          ) : page === "join" && id ? (
            <Join code={id} />
          ) : page === "trips" || page === "callback" ? (
            <Trips />
          ) : page === "me" ? (
            <Me />
          ) : (
            <Home />
          )}
        </Suspense>
        <Beacon />
        <Later />
        {!travelling && <Dock page={page} />}
      </GuideProvider>
    </ToastProvider>
  );
}
