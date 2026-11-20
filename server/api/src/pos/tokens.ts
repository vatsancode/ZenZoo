import { hashAgentToken } from "../auth/agentToken";
import { randomSecret } from "../oauth/tokens";

/** A till's access token lasts an hour; the refresh token that renews it lasts 30 days. */
export const POS_ACCESS_TTL_SECONDS = 60 * 60;
export const POS_REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;

export interface NewPosTokens {
  accessToken: string;
  refreshToken: string;
  /** Only these fingerprints go to the database; the raw tokens go to the till and nowhere else. */
  accessHash: string;
  refreshHash: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
}

/** Makes a fresh access + refresh pair, with the fingerprints and expiry times to save. */
export function newPosTokens(): NewPosTokens {
  const accessToken = randomSecret("zz_pa_");
  const refreshToken = randomSecret("zz_pr_");
  const now = Date.now();
  return {
    accessToken,
    refreshToken,
    accessHash: hashAgentToken(accessToken),
    refreshHash: hashAgentToken(refreshToken),
    accessExpiresAt: new Date(now + POS_ACCESS_TTL_SECONDS * 1000),
    refreshExpiresAt: new Date(now + POS_REFRESH_TTL_SECONDS * 1000),
  };
}

/** The fingerprint stored for a token (same scrambling as agent tokens, so one rule for both). */
export function hashPosToken(token: string): string {
  return hashAgentToken(token);
}
