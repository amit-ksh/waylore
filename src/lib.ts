import { useEffect, useRef, useState } from "react";

export function go(path: string) {
  history.pushState(null, "", path);
  dispatchEvent(new PopStateEvent("popstate"));
  scrollTo(0, 0);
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

export const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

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
