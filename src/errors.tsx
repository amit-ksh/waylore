import { Component, type ReactNode } from "react";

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
      <main className="page">
        <div className="card stack" style={{ marginTop: 40 }}>
          <h1 style={{ fontSize: 24 }}>Something broke</h1>
          <p className="quiet">Your trips are safe. Reload the page to carry on.</p>
          <button className="btn" style={{ justifySelf: "start" }} onClick={() => location.reload()}>Reload</button>
        </div>
      </main>
    );
  }
}
