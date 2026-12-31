import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalMutation, mutation, type ActionCtx } from "./_generated/server";
import { limits } from "./lib/queue";
import { report } from "./lib/report";
import { endpoint, extractWishes, key } from "./lib/services";
import { guest, requireViewer } from "./lib/viewer";

export const uploadUrl = mutation({
  args: { guest },
  handler: async (ctx, args) => {
    await requireViewer(ctx, args.guest);
    return await ctx.storage.generateUploadUrl();
  },
});

export const allow = internalMutation({
  args: { guest },
  handler: async (ctx, args) => {
    await requireViewer(ctx, args.guest);
    if (!(await limits.limit(ctx, "voice")).ok) throw new ConvexError("Voice is full for today. Type instead.");
  },
});

/** Speech to text. The recording and AssemblyAI's copy are deleted whatever happens. */
async function transcribe(ctx: ActionCtx, secret: string | undefined, storageId: Id<"_storage">): Promise<string> {
  let transcriptId: string | undefined;
  const call = async (path: string, init?: RequestInit) => {
    const headers = { authorization: key("ASSEMBLYAI_API_KEY") };
    const res = await fetch(endpoint(`https://api.assemblyai.com/v2/${path}`), { ...init, headers: { ...headers, ...init?.headers } });
    if (!res.ok) throw new Error(`AssemblyAI request failed with status ${res.status}`);
    return await res.json();
  };
  try {
    await ctx.runMutation(internal.voice.allow, { guest: secret });
    const audio = await ctx.storage.get(storageId);
    if (!audio) throw new ConvexError("The recording did not upload");
    if (audio.size > 8_000_000) throw new ConvexError("The recording is too long");
    const { upload_url } = await call("upload", { method: "POST", body: audio });
    const job = await call("transcript", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ audio_url: upload_url, language_detection: true, speech_models: ["assemblyai-stt-3-7", "universal-2"] }),
    });
    transcriptId = job.id;
    for (let i = 0; i < 40; i++) {
      const state = await call(`transcript/${job.id}`);
      if (state.status === "completed") return String(state.text ?? "").slice(0, 1000);
      if (state.status === "error") throw new ConvexError("I didn't catch that. Try again a little closer, or type instead");
      await new Promise((done) => setTimeout(done, 1500));
    }
    throw new ConvexError("Transcription took too long");
  } finally {
    await ctx.storage.delete(storageId);
    if (transcriptId) await call(`transcript/${transcriptId}`, { method: "DELETE" }).catch((e) => report("deleteTranscript", e));
  }
}

export const question = action({
  args: { guest, storageId: v.id("_storage") },
  handler: async (ctx, args): Promise<string> => {
    return (await transcribe(ctx, args.guest, args.storageId)).slice(0, 200);
  },
});

/** Returns what was heard for the speaker to check. Nothing is saved until they confirm. */
export const preferences = action({
  args: { guest, storageId: v.id("_storage") },
  handler: async (ctx, args): Promise<{ heard: string; interests: string[]; pace: "easy" | "full"; foodNeeds: string }> => {
    const heard = await transcribe(ctx, args.guest, args.storageId);
    let wishes = null;
    try {
      wishes = await extractWishes(heard);
    } catch (e) {
      await report("extractWishes", e);
    }
    return { heard, interests: [], pace: "easy", foodNeeds: "", ...wishes };
  },
});
