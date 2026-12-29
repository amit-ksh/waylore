import { useSyncExternalStore } from "react";
import { isNative } from "./offline";

// Pip's voice comes from the device itself, so nothing is sent anywhere and it works offline.
const synth = typeof speechSynthesis === "undefined" ? null : speechSynthesis;
let speaking = "";
const listeners = new Set<() => void>();
const set = (id: string) => {
  speaking = id;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

// Android's web view has no voice of its own, so the apps use the phone's.
const phone = () => import("@capacitor-community/text-to-speech").then((m) => m.TextToSpeech);
export const canSpeak = isNative() || Boolean(synth);

/** Says something aloud, replacing whatever was being said. */
export function say(text: string, id = text) {
  if (isNative()) {
    set(id);
    void phone()
      .then(async (voice) => {
        await voice.stop();
        await voice.speak({ text, lang: "en-US", pitch: 1.2 });
      })
      .catch(() => {})
      .finally(() => speaking === id && set(""));
    return;
  }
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
  if (isNative() && speaking) void phone().then((voice) => voice.stop());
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
