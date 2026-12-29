import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useConvexAuth } from "convex/react";
import { useAuth } from "@workos-inc/authkit-react";
import { api } from "../convex/_generated/api";
import { openOutside } from "./native";
import { forgetPerson, isNative, useKept, useOnline } from "./offline";

export type Session = {
  /** Spread into every call that needs to know who is asking. */
  auth: { guest?: string };
  ready: boolean;
  name: string;
  points: number;
  workos: boolean;
  signIn: () => void;
  signOut: () => void;
  rename: (name: string) => void;
};

const Context = createContext<Session | null>(null);
export const useSession = () => useContext(Context)!;

let memorySecret = "";
function guestSecret(): string {
  const make = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  try {
    let secret = localStorage.getItem("waylore-guest");
    if (!secret) localStorage.setItem("waylore-guest", (secret = make()));
    return secret;
  } catch {
    return (memorySecret ||= make());
  }
}

/** Makes sure a user row exists before anything needs one. */
function useProfile(auth: { guest?: string }, allowed: boolean, suggested: string) {
  const me = useQuery(convexQuery(api.users.me, allowed ? auth : "skip"));
  const save = useMutation({ mutationFn: useConvexMutation(api.users.save) });
  const { mutate } = save;
  const missing = allowed && me.data === null;
  useEffect(() => {
    if (missing) mutate({ ...auth, name: suggested });
  }, [missing, mutate, auth.guest, suggested]);
  // Without a connection the last known person is used, so a saved trip still opens.
  const online = useOnline();
  const kept = useKept("me", me.data ?? undefined, true);
  const who = me.data ?? (online ? undefined : kept);
  return {
    ready: Boolean(who) && (allowed || !online),
    name: who?.name ?? "",
    points: who?.points ?? 0,
    rename: (name: string) => mutate({ ...auth, name }),
  };
}

export function GuestSession({ children }: { children: ReactNode }) {
  const [auth] = useState(() => ({ guest: guestSecret() }));
  const profile = useProfile(auth, true, "Traveller");
  return <Context.Provider value={{ auth, ...profile, workos: false, signIn: () => {}, signOut: () => {} }}>{children}</Context.Provider>;
}

export function WorkosSession({ children }: { children: ReactNode }) {
  const { user, signIn, signOut, getSignInUrl } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const profile = useProfile({}, isAuthenticated, user?.firstName ?? "Traveller");
  return (
    <Context.Provider value={{ auth: {}, ...profile, workos: true, signIn: () => {
          // Come back to the same page afterwards.
          try {
            sessionStorage.setItem("waylore-return", location.pathname + location.search);
          } catch {}
          // Inside the app, signing in happens in the phone's own browser: Google refuses embedded ones.
          if (isNative()) void getSignInUrl().then(openOutside);
          else void signIn();
        }, signOut: () => { forgetPerson(); if (isNative()) void signOut({ navigate: false }).finally(() => location.replace("/")); else void signOut(); } }}>
      {children}
    </Context.Provider>
  );
}
