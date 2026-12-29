import type { AuthConfig } from "convex/server";
import { WORKOS_CLIENT_ID as clientId, WORKOS_ISSUER_ID } from "./lib/publicConfig";

// WorkOS AuthKit issues the access tokens. With no client ID set, the app uses guest identities.

export default {
  providers: clientId
    ? [
        {
          type: "customJwt",
          issuer: `https://api.workos.com/`,
          algorithm: "RS256",
          jwks: `https://api.workos.com/sso/jwks/${clientId}`,
          applicationID: clientId,
        },
        ...[...new Set([clientId, WORKOS_ISSUER_ID])].map((id) => ({
          type: "customJwt" as const,
          issuer: `https://api.workos.com/user_management/${id}`,
          algorithm: "RS256" as const,
          jwks: `https://api.workos.com/sso/jwks/${clientId}`,
        })),
      ]
    : [],
} satisfies AuthConfig;
