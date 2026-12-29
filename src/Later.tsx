import { useEffect, useRef } from "react";
import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "../convex/_generated/api";
import { reason } from "./lib";
import { sentLater, useOnline, useWaiting } from "./offline";
import { useSession } from "./session";
import { useToast } from "./ui";

/** Sends check-ins made without a connection once there is one again. */
export function Later() {
  const session = useSession();
  const online = useOnline();
  const waiting = useWaiting();
  const toast = useToast();
  const checkIn = useConvexMutation(api.checkins.checkIn);
  const busy = useRef(false);
  useEffect(() => {
    const next = waiting[0];
    if (!online || !session.ready || !next || busy.current) return;
    busy.current = true;
    const { name, ...args } = next;
    checkIn({ ...session.auth, ...args })
      .then(({ gained, dailies }) => toast({ text: `${name} counted: +${gained + dailies.reduce((n, d) => n + d.xp, 0)} XP` }))
      // The quest or trip may be gone by now. Trying again would not bring it back.
      .catch((e) => toast({ text: `${name} could not be counted. ${reason(e)}` }))
      .finally(() => {
        busy.current = false;
        sentLater(next);
      });
  }, [online, session.ready, waiting]);
  return null;
}
