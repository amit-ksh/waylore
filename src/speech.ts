import { useSyncExternalStore } from "react";

// Pip's voice comes from the device itself, so nothing is sent anywhere and it works offline.
const synth = typeof speechSynthesis === "undefined" ? null : speechSynthesis;
let speaking = "";
const listeners = new Set<() => void>();
const set = (id: string) => {
  speaking = id;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export const canSpeak = Boolean(synth);

/** Says something aloud, replacing whatever was being said. */
export function say(text: string, id = text) {
  if (!synth) return;
  synth.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = "en";
  words.pitch = 1.25;
  const done = () => speaking === id && set("");
  words.onend = done;
  words.onerror = done;
  set(id);
  synth.speak(words);
}
export function hush() {
  synth?.cancel();
  set("");
}
export const useSpeaking = () => useSyncExternalStore(subscribe, () => speaking);

const KEY = "waylore-voice";
/** Whether turns are read out on the way. Remembered on this device. */
export const voiceOn = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
export const setVoice = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
  if (!on) hush();
};
