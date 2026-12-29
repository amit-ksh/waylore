import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import * as Sentry from "@sentry/react";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexQueryClient } from "@convex-dev/react-query";
import { ConvexProviderWithAuthKit } from "@convex-dev/workos";
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react";
import { MotionConfig } from "motion/react";
import { WORKOS_CLIENT_ID } from "../convex/lib/publicConfig";
import App from "./App";
import { GuestSession, WorkosSession } from "./session";
import "./theme.css";

// The browser walkthrough cannot sign in, so it starts the dev server with VITE_GUEST_ONLY=1.
const workosId = import.meta.env.VITE_GUEST_ONLY === "1" ? "" : WORKOS_CLIENT_ID;
const url = import.meta.env.VITE_CONVEX_URL as string | undefined;
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
if (dsn) Sentry.init({ dsn, integrations: [Sentry.browserTracingIntegration()], tracesSampleRate: 0.2 });

// TanStack Query owns requests and caching; Convex pushes live updates into its cache.
function providers(children: React.ReactNode) {
  if (!url) return children;
  const convex = new ConvexReactClient(url);
  const bridge = new ConvexQueryClient(convex);
  const client = new QueryClient({
    defaultOptions: { queries: { queryKeyHashFn: bridge.hashFn(), queryFn: bridge.queryFn() } },
    // Only the message is sent: request arguments can hold budgets and locations.
    mutationCache: new MutationCache({ onError: (e) => Sentry.captureMessage(e instanceof Error ? e.message : String(e), "warning") }),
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
      redirectUri={`${location.origin}/callback`}
      onRedirectCallback={() => {
        history.replaceState(null, "", "/trips");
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
    <Sentry.ErrorBoundary fallback={<main className="shell"><div className="glass empty">Something broke. Reload the page.</div></main>}>
      <MotionConfig reducedMotion="user">{providers(<App connected={Boolean(url)} />)}</MotionConfig>
    </Sentry.ErrorBoundary>
  </StrictMode>,
);
