import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexQueryClient } from "@convex-dev/react-query";
import { MotionConfig } from "motion/react";
import App from "./App";
import "./theme.css";

const url = import.meta.env.VITE_CONVEX_URL as string | undefined;

// TanStack Query owns requests and caching; Convex pushes live updates into its cache.
function providers(children: React.ReactNode) {
  if (!url) return children;
  const convex = new ConvexReactClient(url);
  const bridge = new ConvexQueryClient(convex);
  const client = new QueryClient({
    defaultOptions: { queries: { queryKeyHashFn: bridge.hashFn(), queryFn: bridge.queryFn() } },
  });
  bridge.connect(client);
  return (
    <ConvexProvider client={convex}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ConvexProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">{providers(<App connected={Boolean(url)} />)}</MotionConfig>
  </StrictMode>,
);
