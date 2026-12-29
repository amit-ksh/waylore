import * as Speech from "expo-speech";
import { useSyncExternalStore } from "react";
import { read, write } from "./offline";

// Pip's voice is the phone's own, so nothing is sent anywhere and it works offline.
let speaking = "";
const listeners = new Set<() => void>();
const set = (id: string) => {
  speaking = id;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export function say(text: string, id = text) {
  void Speech.stop();
  const done = () => {
    if (speaking === id) set("");
  };
  set(id);
  Speech.speak(text, { language: "en", pitch: 1.2, onDone: done, onStopped: done, onError: done });
}
export function hush() {
  void Speech.stop();
  set("");
}
export const useSpeaking = () => useSyncExternalStore(subscribe, () => speaking);
export const voiceOn = () => read<boolean>("voice") ?? false;
export const setVoice = (on: boolean) => {
  write("voice", on);
  if (!on) hush();
};
