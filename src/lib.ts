import { useEffect, useRef, useState } from "react";

export function go(path: string, replace = false) {
  history[replace ? "replaceState" : "pushState"](null, "", path);
  dispatchEvent(new PopStateEvent("popstate"));
  if (!replace) scrollTo(0, 0);
}

/** Phones have a good share sheet. On a computer a copied link or saved picture is more useful. */
export const onPhone = () => matchMedia("(pointer: coarse)").matches;

/** Shares through the phone's own sheet, or copies. Resolves to what happened. */
export async function share(data: ShareData, copy: string): Promise<"shared" | "copied" | "closed"> {
  try {
    if (onPhone() && navigator.share) {
      await navigator.share(data);
      return "shared";
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") return "closed";
  }
  await navigator.clipboard.writeText(copy);
  return "copied";
}

/** The message from a Convex error, without the server framing. */
export function reason(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  return /Uncaught Error: ([^\n]+?)(?: at |\n|$)/.exec(text)?.[1] ?? "That did not work. Check your connection and try again.";
}

export const isoDay = (offset = 0) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const day = (iso: string) => new Date(`${iso}T00:00:00`);
const range = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
export const datesText = (start: string, end: string) => range.formatRange(day(start), day(end));
export const dayText = (start: string, n: number) => {
  const d = day(start);
  d.setDate(d.getDate() + n - 1);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};

export function money(amount: number, currency?: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency!, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${Math.round(amount)} ${currency ?? ""}`.trim();
  }
}

const RANKS = [["Newcomer", 0], ["Explorer", 300], ["Local", 1000]] as const;
export function rankOf(points: number) {
  const at = RANKS.findLastIndex(([, from]) => points >= from);
  const next = RANKS[at + 1];
  return { name: RANKS[at][0], next: next && { name: next[0], left: next[1] - points }, progress: next ? (points - RANKS[at][1]) / (next[1] - RANKS[at][1]) : 1 };
}

export const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");
export const away = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);

export type Position = { lat: number; lng: number };

/** Resolves to null when location is refused or slow; check-in still works as "visited". */
export const locate = () =>
  new Promise<Position | null>((done) => {
    if (!navigator.geolocation) return done(null);
    navigator.geolocation.getCurrentPosition(
      (p) => done({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => done(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30_000 },
    );
  });

export async function upload(url: string, file: Blob): Promise<string> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
  if (!res.ok) throw new Error("Uncaught Error: The upload failed. Try again.");
  return (await res.json()).storageId;
}

/** Records up to 30 seconds and hands back the audio. */
export function useRecorder(onDone: (audio: Blob) => void) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => () => {
    const r = recorder.current;
    if (r && r.state !== "inactive") {
      r.onstop = null;
      r.stop();
    }
    r?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  async function toggle() {
    if (recorder.current?.state === "recording") return recorder.current.stop();
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const timer = setTimeout(() => r.state === "recording" && r.stop(), 30_000);
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        done.current(new Blob(chunks, { type: r.mimeType || "audio/webm" }));
      };
      recorder.current = r;
      r.start();
      setRecording(true);
    } catch {
      setError("No microphone available. Type instead.");
    }
  }
  return { recording, error, toggle };
}
