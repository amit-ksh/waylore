export { away, datesText, dayText, isDone, isoDay, levelOf, minutes, money, reason, siteOf, worthOf, type Position } from "../shared/play";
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

/** Which card a sideways row has come to rest on, or undefined when it does not scroll. */
export function nearestCard(row: HTMLElement | null): number | undefined {
  if (!row || row.scrollWidth <= row.clientWidth + 1) return;
  const from = (i: number) => Math.abs((row.children[i] as HTMLElement).offsetLeft - (row.children[0] as HTMLElement).offsetLeft - row.scrollLeft);
  let best = 0;
  for (let i = 1; i < row.children.length; i++) if (from(i) < from(best)) best = i;
  return row.scrollLeft + row.clientWidth >= row.scrollWidth - 2 ? row.children.length - 1 : best;
}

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
