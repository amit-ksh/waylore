import * as Crypto from "expo-crypto";
import { registerRootComponent } from "expo";

// Hermes has no secure random numbers of its own, and Convex names its sessions with them.
const scope = globalThis as { crypto?: Partial<Crypto> };
scope.crypto ??= {};
scope.crypto.getRandomValues ??= ((list: Uint8Array) => Crypto.getRandomValues(list)) as Crypto["getRandomValues"];

// Loaded after the lines above, so they are in place first.
registerRootComponent((require("./src/App") as typeof import("./src/App")).default);
