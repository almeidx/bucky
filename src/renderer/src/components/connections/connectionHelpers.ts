import { getProviderTemplate } from "../../../../shared/providers.js";
import type { ConnectionMetadata } from "../../../../shared/types.js";

export function providerDisplayName(provider: ConnectionMetadata["provider"]): string {
  return getProviderTemplate(provider).name;
}

export function redactedEndpointPreview(endpoint: string | undefined): string {
  const trimmed = endpoint?.trim() ?? "";
  if (!trimmed) {
    return "";
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.username) {
      parsed.username = "[REDACTED]";
    }
    if (parsed.password) {
      parsed.password = "[REDACTED]";
    }
    for (const key of parsed.searchParams.keys()) {
      if (isSensitiveEndpointParam(key)) {
        parsed.searchParams.set(key, "[REDACTED]");
      }
    }
    return parsed.toString().replaceAll("%5BREDACTED%5D", "[REDACTED]");
  } catch {
    return redactedEndpointFallback(trimmed);
  }
}

export function isHttpEndpoint(endpoint: string | undefined): boolean {
  return endpoint?.trim().toLowerCase().startsWith("http://") ?? false;
}

export function connectionHasStoredSecret(connection: ConnectionMetadata | undefined): boolean {
  return Boolean(
    connection && (connection.maskedAccessKeyId.trim() || connection.secretStorage === "plaintext"),
  );
}

function redactedEndpointFallback(endpoint: string): string {
  return endpoint
    .replace(/\/\/[^/@\s]+@/gu, "//[REDACTED]@")
    .replace(
      /((?:^|[?&#\s])[^=&\s]*(?:signature|credential|token|authorization|access.?key|secret|password)[^=&\s]*=)[^&\s]+/giu,
      "$1[REDACTED]",
    );
}

function isSensitiveEndpointParam(key: string): boolean {
  return /signature|credential|token|authorization|access.?key|secret|password/iu.test(key);
}
