import { env } from "../_generated/server";

/** Sends a failed background job to Sentry. Only the step name and error message are sent. */
export async function report(step: string, error: unknown): Promise<number | undefined> {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`${step}: ${message}`);
  if (!env.SENTRY_DSN) return;
  try {
    const dsn = new URL(env.SENTRY_DSN);
    const project = dsn.pathname.replace(/^\//, "");
    const event_id = crypto.randomUUID().replace(/-/g, "");
    const event = { event_id, level: "error", platform: "javascript", tags: { step }, message: { formatted: `${step}: ${message}` } };
    const res = await fetch(`${dsn.protocol}//${dsn.host}/api/${project}/envelope/?sentry_key=${dsn.username}&sentry_version=7`, {
      method: "POST",
      body: `${JSON.stringify({ event_id })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}\n`,
    });
    return res.status;
  } catch {
    // Reporting must never break the job it reports on.
  }
}
