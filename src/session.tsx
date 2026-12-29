import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useConvexAuth } from "convex/react";
import { useAuth } from "@workos-inc/authkit-react";
import { api } from "../convex/_generated/api";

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
  return {
    ready: allowed && Boolean(me.data),
    name: me.data?.name ?? "",
    points: me.data?.points ?? 0,
    rename: (name: string) => mutate({ ...auth, name }),
  };
}

export function GuestSession({ children }: { children: ReactNode }) {
  const [auth] = useState(() => ({ guest: guestSecret() }));
  const profile = useProfile(auth, true, "Traveller");
  return <Context.Provider value={{ auth, ...profile, workos: false, signIn: () => {}, signOut: () => {} }}>{children}</Context.Provider>;
}

export function WorkosSession({ children }: { children: ReactNode }) {
  const { user, signIn, signOut } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const profile = useProfile({}, isAuthenticated, user?.firstName ?? "Traveller");
  return (
    <Context.Provider value={{ auth: {}, ...profile, workos: true, signIn: () => {
          // Come back to the same page afterwards.
          try {
            sessionStorage.setItem("waylore-return", location.pathname + location.search);
          } catch {}
          void signIn();
        }, signOut: () => signOut() }}>
      {children}
    </Context.Provider>
  );
}
