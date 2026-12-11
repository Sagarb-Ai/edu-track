export interface HeaderReader {
  get(name: string): string | null;
}

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, "");
}

function isLocalhostHostOrUrl(value: string): boolean {
  return /^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(
    value.trim(),
  );
}

/**
 * Resolves the external origin (`scheme://host`) from incoming request headers,
 * supporting reverse proxies, HTTPS tunnels, and LAN hosts.
 */
export function resolveRequestOrigin(
  requestHeaders?: HeaderReader | null,
): string | null {
  if (!requestHeaders) return null;

  const rawHost =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!rawHost) return null;

  const host = rawHost.split(",")[0]?.trim();
  if (!host) return null;

  const rawProto = requestHeaders.get("x-forwarded-proto");
  const protoHeader = rawProto?.split(",")[0]?.trim().toLowerCase();
  const proto =
    protoHeader === "http" || protoHeader === "https"
      ? protoHeader
      : isLocalhostHostOrUrl(host)
        ? "http"
        : "https";

  return `${proto}://${host}`;
}

/**
 * Returns the public base URL for links inside emails and invites.
 * Prefers a non-localhost NEXT_PUBLIC_APP_URL, then active request origin,
 * then Vercel deployment URLs, and finally falls back to localhost.
 */
export function getAppBaseUrl(requestHeaders?: HeaderReader | null): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL
    ? normalizeBaseUrl(process.env.NEXT_PUBLIC_APP_URL)
    : null;

  if (configured && !isLocalhostHostOrUrl(configured)) {
    return configured;
  }

  const requestOrigin = resolveRequestOrigin(requestHeaders);
  if (requestOrigin) {
    return normalizeBaseUrl(requestOrigin);
  }

  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercelHost) {
    const cleaned = vercelHost.trim().replace(/^https?:\/\//i, "");
    if (cleaned) {
      return normalizeBaseUrl(`https://${cleaned}`);
    }
  }

  return configured ?? "http://localhost:3000";
}
