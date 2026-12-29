import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexQueryClient } from "@convex-dev/react-query";
import { ConvexProviderWithAuthKit } from "@convex-dev/workos";
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react";
import { MotionConfig } from "motion/react";
import { WORKOS_CLIENT_ID } from "../convex/lib/publicConfig";
import App from "./App";
import { ErrorBoundary, reportProblem } from "./errors";
import { GuestSession, WorkosSession } from "./session";
import { APP_LINK, startNative } from "./native";
import { isNative, startOffline } from "./offline";
import "./theme.css";

startOffline();
void startNative();

// The browser walkthrough cannot sign in, so it starts the dev server with VITE_GUEST_ONLY=1.
const workosId = import.meta.env.VITE_GUEST_ONLY === "1" ? "" : WORKOS_CLIENT_ID;
const url = import.meta.env.VITE_CONVEX_URL as string | undefined;

// TanStack Query owns requests and caching; Convex pushes live updates into its cache.
function providers(children: React.ReactNode) {
  if (!url) return children;
  const convex = new ConvexReactClient(url);
  const bridge = new ConvexQueryClient(convex);
  const client = new QueryClient({
    defaultOptions: { queries: { queryKeyHashFn: bridge.hashFn(), queryFn: bridge.queryFn() } },
    mutationCache: new MutationCache({ onError: reportProblem }),
  });
  bridge.connect(client);
  if (!workosId)
    return (
      <ConvexProvider client={convex}>
        <QueryClientProvider client={client}>
          <GuestSession>{children}</GuestSession>
        </QueryClientProvider>
      </ConvexProvider>
    );
  return (
    // devMode keeps the refresh token in local storage, needed without a custom WorkOS domain.
    <AuthKitProvider
      clientId={workosId}
      redirectUri={`${isNative() ? APP_LINK : location.origin}/callback`}
      onRedirectCallback={() => {
        let back = "/trips";
        try {
          back = sessionStorage.getItem("waylore-return") ?? back;
          sessionStorage.removeItem("waylore-return");
        } catch {}
        history.replaceState(null, "", back);
        dispatchEvent(new PopStateEvent("popstate"));
      }}
      devMode
    >
      <ConvexProviderWithAuthKit client={convex} useAuth={useAuth}>
        <QueryClientProvider client={client}>
          <WorkosSession>{children}</WorkosSession>
        </QueryClientProvider>
      </ConvexProviderWithAuthKit>
    </AuthKitProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">{providers(<App connected={Boolean(url)} />)}</MotionConfig>
    </ErrorBoundary>
  </StrictMode>,
);
