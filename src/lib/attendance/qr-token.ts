import { createHash, randomBytes } from "node:crypto";

export const QR_TOKEN_TTL_SECONDS = 90;
const QR_PAYLOAD_PREFIX = "edutrack:v1:";

export function generateQrSecretToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashQrToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function encodeQrPayload(rawToken: string): string {
  return `${QR_PAYLOAD_PREFIX}${rawToken}`;
}

export function parseQrPayload(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(QR_PAYLOAD_PREFIX)) {
    return null;
  }

  const token = trimmed.slice(QR_PAYLOAD_PREFIX.length);
  if (!/^[A-Za-z0-9_-]{24,128}$/.test(token)) {
    return null;
  }

  return token;
}
