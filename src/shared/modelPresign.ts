import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "./constants.js";
import { formatDuration } from "./modelFormatting.js";
import type { PresignRequest } from "./types.js";

export function clampPresignExpiry(
  request: PresignRequest,
  sessionExpiresAt?: string,
  hasSessionToken = Boolean(sessionExpiresAt),
): { expiresInSeconds: number; warnings: string[] } {
  const warnings: string[] = [];
  let max = MAX_SIGV4_PRESIGN_SECONDS;
  const requested = normalizePresignExpirySeconds(request.expiresInSeconds);
  if (hasSessionToken) {
    warnings.push(
      "This connection uses temporary credentials; the URL expires when the session token expires.",
    );
  }
  const sessionExpiry = sessionExpiresAt ? Date.parse(sessionExpiresAt) : undefined;
  if (sessionExpiry !== undefined && Number.isFinite(sessionExpiry)) {
    const remainingRaw = Math.floor((sessionExpiry - Date.now()) / 1000);
    if (remainingRaw <= 0) {
      warnings.push(
        "Session expiration is already past; refresh credentials before sharing this URL.",
      );
    }
    const remaining = Math.max(1, remainingRaw);
    max = Math.min(max, remaining);
  } else if (hasSessionToken && sessionExpiresAt) {
    warnings.push("Session expiration could not be parsed; expiry was not session-clamped.");
  }
  const expiresInSeconds = Math.max(1, Math.min(requested, max));
  if (expiresInSeconds !== requested) {
    warnings.push(`Expiry was clamped to ${formatDuration(expiresInSeconds)}.`);
  }
  return { expiresInSeconds, warnings };
}

function normalizePresignExpirySeconds(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.floor(parsed) : DEFAULT_PRESIGN_SECONDS;
}
