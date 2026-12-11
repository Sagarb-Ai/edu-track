import { createHash, randomBytes } from "node:crypto";

/**
 * Generates a high-entropy, URL-safe invitation token.
 * Only the SHA-256 hash is persisted; the raw token is emailed to the invitee.
 */
export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
