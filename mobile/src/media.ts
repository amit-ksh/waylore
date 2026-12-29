import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";

/** Sends a file from the phone to an upload address, and returns its id. */
export async function upload(url: string, uri: string, type: string): Promise<string> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": type }, body: await new File(uri).bytes() });
  if (!res.ok) throw new Error("Uncaught Error: The upload failed. Try again.");
  return ((await res.json()) as { storageId: string }).storageId;
}

/** Records up to 30 seconds and hands back the file. */
export function useRecorder(onDone: (uri: string) => void) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const on = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = useRef(onDone);
  done.current = onDone;

  const stop = async (use: boolean) => {
    if (!on.current) return;
    on.current = false;
    clearTimeout(timer.current);
    setRecording(false);
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    if (use && recorder.uri) done.current(recorder.uri);
  };
  useEffect(() => () => void stop(false).catch(() => {}), []);

  const toggle = async () => {
    if (on.current) return stop(true);
    setError("");
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) return setError("Pip can't hear you without the microphone. Allow it in settings, or type instead.");
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      on.current = true;
      setRecording(true);
      timer.current = setTimeout(() => void stop(true), 30_000);
    } catch {
      setError("No microphone available. Type instead.");
    }
  };
  return { recording, error, toggle };
}

/** Opens the camera. Null when closed without a photo; throws when it may not be used. */
export async function takePhoto(): Promise<string | null> {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) throw new Error("Uncaught Error: The camera is not allowed. You can change that in settings.");
  const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 });
  return shot.canceled ? null : shot.assets[0].uri;
}
