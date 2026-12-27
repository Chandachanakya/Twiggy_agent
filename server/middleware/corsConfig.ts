export const PRODUCTION_FRONTEND_ORIGIN = 'https://twiggy-agent.vercel.app';

export interface CorsCheckOptions {
  isProd: boolean;
  appUrl?: string;
  allowedOriginsEnv?: string;
}

/**
 * Parses and normalizes an origin URL to `scheme://host[:port]`.
 * Rejects non-HTTP(S) schemes, malformed strings, and literal "null".
 */
export function normalizeOrigin(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null') return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Builds the exact origin allowlist from the production frontend origin,
 * `APP_URL`, and optional comma-separated `ALLOWED_ORIGINS`.
 */
export function buildAllowedOrigins(options: Pick<CorsCheckOptions, 'appUrl' | 'allowedOriginsEnv'>): Set<string> {
  const allowed = new Set<string>([PRODUCTION_FRONTEND_ORIGIN]);

  const normalizedAppUrl = normalizeOrigin(options.appUrl);
  if (normalizedAppUrl) {
    allowed.add(normalizedAppUrl);
  }

  if (options.allowedOriginsEnv) {
    for (const part of options.allowedOriginsEnv.split(',')) {
      const normalized = normalizeOrigin(part);
      if (normalized) {
        allowed.add(normalized);
      }
    }
  }

  return allowed;
}

function isExactLoopbackOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

/**
 * Validates browser `Origin` headers using exact origin matching.
 * - Missing/empty `Origin` is allowed for same-origin and non-browser clients (e.g., MCP Inspector, curl).
 * - In production, only exact allowlisted origins are accepted (no broad substring or wildcard `.run.app` matching).
 * - In development, exact loopback origins (`localhost`, `127.0.0.1`) are also permitted.
 */
export function isCorsOriginAllowed(
  origin: string | undefined,
  options: CorsCheckOptions
): boolean {
  if (!origin) {
    return true;
  }

  const normalized = normalizeOrigin(origin);
  if (!normalized) {
    return false;
  }

  const allowed = buildAllowedOrigins(options);
  if (allowed.has(normalized)) {
    return true;
  }

  if (!options.isProd && isExactLoopbackOrigin(normalized)) {
    return true;
  }

  return false;
}
