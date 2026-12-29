/**
 * Public settings, shared by the server and the browser. Nothing secret belongs here.
 * Paste your WorkOS client ID (client_...) to require WorkOS sign-in and switch guest access off.
 */
export const WORKOS_CLIENT_ID: string = "client_01MB0Y6J6PD5ZJRX3RPXTVWPGK";

/**
 * WorkOS signs tokens in the name of the environment's main client, which can differ from the client above.
 * It is the "issuer" at https://api.workos.com/user_management/<client ID>/.well-known/openid-configuration.
 */
export const WORKOS_ISSUER_ID: string = "client_01M9WCP1JYXRBYYEJRD00Z17F3";
