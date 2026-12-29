import { useEffect, useRef, useState } from "react";
import { shareLink } from "./native";
import { isNative } from "./offline";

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
    if (isNative()) {
      await shareLink(data);
      return "shared";
    }
    if (onPhone() && navigator.share) {
      await navigator.share(data);
      return "shared";
    }
  } catch (e) {
    if ((e as Error).name === "AbortError" || /cancell?ed/i.test((e as Error).message)) return "closed";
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

/** What a check-in is worth: close by, and from further away. The server decides; this is only for showing. */
export const WORTH = { main: { near: 100, far: 30 }, side: { near: 40, far: 10 } } as const;

const TITLES = [[1, "Newcomer"], [2, "Wanderer"], [4, "Explorer"], [6, "Pathfinder"], [9, "Local legend"]] as const;
const xpFor = (level: number) => 25 * (level - 1) * (level + 2);
/** Levels come at 100, 250, 450, 700, 1,000 XP and so on, each a little further than the last. */
export function levelOf(xp: number) {
  const level = Math.floor((-1 + Math.sqrt(1 + 4 * (2 + xp / 25))) / 2);
  const from = xpFor(level);
  const to = xpFor(level + 1);
  return { level, title: TITLES.findLast(([at]) => level >= at)![1], left: to - xp, progress: (xp - from) / (to - from) };
}

export const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");
export const away = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);

export type Position = { lat: number; lng: number };

/** Which card a sideways row has come to rest on, or undefined when it does not scroll. */
export function nearestCard(row: HTMLElement | null): number | undefined {
  if (!row || row.scrollWidth <= row.clientWidth + 1) return;
  const from = (i: number) => Math.abs((row.children[i] as HTMLElement).offsetLeft - (row.children[0] as HTMLElement).offsetLeft - row.scrollLeft);
  let best = 0;
  for (let i = 1; i < row.children.length; i++) if (from(i) < from(best)) best = i;
  return row.scrollLeft + row.clientWidth >= row.scrollWidth - 2 ? row.children.length - 1 : best;
}

export const minutes = (seconds: number) => {
  const m = Math.max(1, Math.round(seconds / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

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
