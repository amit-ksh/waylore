import { Component, type ReactNode } from "react";
import { Says } from "./ui";

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
// Loaded on its own, so error reporting never delays the first screen.
const sentry = dsn
  ? import("@sentry/react").then((S) => {
      S.init({ dsn, integrations: [S.browserTracingIntegration()], tracesSampleRate: 0.2 });
      return S;
    })
  : undefined;

/** Only the message is sent: request arguments can hold budgets and locations. */
export const reportProblem = (e: unknown) => void sentry?.then((S) => S.captureMessage(e instanceof Error ? e.message : String(e), "warning")).catch(() => {});

export class ErrorBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  componentDidCatch(error: Error) {
    void sentry?.then((S) => S.captureException(error)).catch(() => {});
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="panel fit low" style={{ padding: 20 }}>
        <div className="stack">
          <h1>Something broke</h1>
          <Says pose="oops">Your quests are safe. Reload the page to carry on.</Says>
          <button className="btn full" onClick={() => location.reload()}>Reload</button>
        </div>
      </main>
    );
  }
}
