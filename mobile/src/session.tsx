import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { ConvexProvider, ConvexProviderWithAuth, useConvexAuth, type ConvexReactClient } from "convex/react";
import { api } from "../../convex/_generated/api";
import { WORKOS_CLIENT_ID } from "../../convex/lib/publicConfig";
import { belongsTo, forgetPerson, read, useKept, useOnline, write } from "./offline";

export type Session = { auth: { guest?: string }; ready: boolean; name: string; points: number; workos: boolean; busy: boolean; signIn: () => void; signOut: () => void; rename: (name: string) => void };
const Context = createContext<Session | null>(null);
export const useSession = () => useContext(Context)!;

/** Test builds can use a guest identity. The server allows it only while ALLOW_GUESTS is on. */
export const GUEST = process.env.EXPO_PUBLIC_GUEST === "1";

// --- WorkOS, in the phone's own browser. The refresh token lives in the phone's secure store. ---
const RETURN = "app.waylore://auth/callback";
const API = "https://api.workos.com/user_management";
const REFRESH = "waylore-refresh";
type Tokens = { access: string; until: number };
let tokens: Tokens | null = null;
let state: { loading: boolean; signedIn: boolean } = { loading: true, signedIn: false };
const listeners = new Set<() => void>();
const set = (next: typeof state) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

const urlSafe = (s: string) => s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => urlSafe(btoa(String.fromCharCode(...Crypto.getRandomBytes(32))));

class Refused extends Error {}
async function exchange(body: Record<string, string>): Promise<Tokens & { id: string; firstName?: string }> {
  const res = await fetch(`${API}/authenticate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_id: WORKOS_CLIENT_ID, ...body }) });
  // Only a clear refusal ends a session. A bad connection does not.
  if (res.status >= 400 && res.status < 500 && res.status !== 429) throw new Refused("Sign-in was refused");
  if (!res.ok) throw new Error("Sign-in is not available right now");
  const data = (await res.json()) as { access_token: string; refresh_token: string; user: { id: string; first_name?: string | null } };
  await SecureStore.setItemAsync(REFRESH, data.refresh_token);
  const part = data.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  tokens = { access: data.access_token, until: (JSON.parse(atob(part)) as { exp: number }).exp * 1000 };
  return { ...tokens, id: data.user.id, firstName: data.user.first_name ?? undefined };
}
let refreshing: Promise<string | null> | null = null;
/** One refresh at a time: each refresh token works only once. */
const refresh = () =>
  (refreshing ??= (async () => {
    const token = await SecureStore.getItemAsync(REFRESH);
    if (!token) return null;
    try {
      return (await exchange({ grant_type: "refresh_token", refresh_token: token })).access;
    } catch (e) {
      if (e instanceof Refused) {
        await SecureStore.deleteItemAsync(REFRESH);
        tokens = null;
        set({ loading: false, signedIn: false });
      }
      return null;
    }
  })().finally(() => (refreshing = null)));

void SecureStore.getItemAsync(REFRESH).then((t) => set({ loading: false, signedIn: Boolean(t) }), () => set({ loading: false, signedIn: false }));

/** Returns a message when something went wrong, and nothing when it worked or was closed. */
async function signIn(): Promise<string | undefined> {
  const verifier = random();
  const check = random();
  const challenge = urlSafe(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  const query = new URLSearchParams({ client_id: WORKOS_CLIENT_ID, redirect_uri: RETURN, response_type: "code", provider: "authkit", state: check, code_challenge: challenge, code_challenge_method: "S256" });
  const result = await WebBrowser.openAuthSessionAsync(`${API}/authorize?${query}`, RETURN);
  if (result.type !== "success") return;
  const back = new URLSearchParams(result.url.split("?")[1] ?? "");
  const code = back.get("code");
  if (!code || back.get("state") !== check) return "Sign-in did not finish. Try again.";
  try {
    const { id, firstName } = await exchange({ grant_type: "authorization_code", code, code_verifier: verifier });
    belongsTo(id);
    write("firstName", firstName);
    set({ loading: false, signedIn: true });
  } catch (e) {
    return e instanceof Error ? e.message : "Sign-in failed";
  }
}
async function signOut() {
  forgetPerson();
  tokens = null;
  await SecureStore.deleteItemAsync(REFRESH);
  set({ loading: false, signedIn: false });
}

function useWorkosAuth() {
  const { loading, signedIn } = useSyncExternalStore(subscribe, () => state);
  const fetchAccessToken = useCallback(async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => (!forceRefreshToken && tokens && tokens.until - Date.now() > 30_000 ? tokens.access : await refresh()), []);
  return useMemo(() => ({ isLoading: loading, isAuthenticated: signedIn, fetchAccessToken }), [loading, signedIn, fetchAccessToken]);
}

export function Backend({ client, children }: { client: ConvexReactClient; children: ReactNode }) {
  return GUEST ? <ConvexProvider client={client}>{children}</ConvexProvider> : <ConvexProviderWithAuth client={client} useAuth={useWorkosAuth}>{children}</ConvexProviderWithAuth>;
}

/** Makes sure a user row exists before anything needs one. */
function useProfile(auth: { guest?: string }, allowed: boolean, suggested: string, known = true) {
  const me = useQuery(convexQuery(api.users.me, allowed ? auth : "skip"));
  const { mutate } = useMutation({ mutationFn: useConvexMutation(api.users.save) });
  const missing = allowed && me.data === null;
  useEffect(() => {
    if (missing) mutate({ ...auth, name: suggested });
  }, [missing, mutate, auth.guest, suggested]);
  const online = useOnline();
  const kept = useKept("me", me.data ?? undefined, true);
  const who = me.data === null ? undefined : (me.data ?? kept);
  return {
    // Without a connection, the kept person counts only while their session has not been ended.
    ready: Boolean(who) && (allowed || (!online && known)),
    name: who?.name ?? "",
    points: who?.points ?? 0,
    rename: (name: string) => mutate({ ...auth, name }),
  };
}

function Guest({ children }: { children: ReactNode }) {
  const [auth] = useState(() => {
    let guest = read<string>("guest");
    if (!guest) write("guest", (guest = [...Crypto.getRandomBytes(32)].map((b) => b.toString(16).padStart(2, "0")).join("")));
    return { guest };
  });
  const profile = useProfile(auth, true, "Traveller");
  return <Context.Provider value={{ auth, ...profile, workos: false, busy: false, signIn: () => {}, signOut: () => {} }}>{children}</Context.Provider>;
}
const nobody = {};
function Workos({ children, onProblem }: { children: ReactNode; onProblem: (text: string) => void }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [busy, setBusy] = useState(false);
  const { signedIn } = useSyncExternalStore(subscribe, () => state);
  const profile = useProfile(nobody, isAuthenticated, read<string>("firstName") ?? "Traveller", signedIn);
  const start = () => {
    if (busy) return;
    setBusy(true);
    void signIn().then((problem) => problem && onProblem(problem), () => onProblem("Sign-in could not open. Check your connection.")).finally(() => setBusy(false));
  };
  return <Context.Provider value={{ auth: nobody, ...profile, workos: true, busy: busy || isLoading || (isAuthenticated && !profile.ready), signIn: start, signOut: () => void signOut() }}>{children}</Context.Provider>;
}
export const SessionProvider = GUEST ? ({ children }: { children: ReactNode; onProblem: (text: string) => void }) => <Guest>{children}</Guest> : Workos;
