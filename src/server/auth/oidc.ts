import "server-only";
// Enterprise SSO readiness (Microsoft Entra ID via OIDC).
//
// STATUS: NOT IMPLEMENTED in Phase 1. The data model is ready (User.externalId
// stores the OIDC subject) and the session layer accepts provider "oidc", but
// the authorization-code + PKCE flow is not wired. The login page only shows
// SSO as "not configured"; there is no button that pretends to work.
//
// To finish (Phase 5): implement /api/auth/oidc/start and /callback with
// openid-client, validate id_token (iss, aud, nonce), map Entra group claims
// to Role.key, upsert User by externalId, then call createSession(user.id, "oidc").

export interface OidcConfig { issuer: string; clientId: string; redirectUri: string }

export function oidcConfig(): OidcConfig | null {
  const issuer = process.env.OIDC_ISSUER, clientId = process.env.OIDC_CLIENT_ID, redirectUri = process.env.OIDC_REDIRECT_URI;
  return issuer && clientId && redirectUri ? { issuer, clientId, redirectUri } : null;
}

export const OIDC_IMPLEMENTED = false;
