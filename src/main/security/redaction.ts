import { normalizeOptionalTrimmedString } from "../normalization.js";

const SECRET_PATTERNS = [
  /AWS4-HMAC-SHA256\s+Credential=[^,\s]+/giu,
  /(Authorization=)[^&\s]+/giu,
  /((?:Authorization|authorization)\s*:\s*)[^\n\r]+/giu,
  /((?:Authorization|authorization)["']?\s*[:=]\s*["']?)[^"',\n\r}]+/giu,
  /([?&]X-Amz-Signature=)[^&\s]+/giu,
  /([?&]X-Amz-Credential=)[^&\s]+/giu,
  /([?&]X-Amz-Security-Token=)[^&\s]+/giu,
  /([?&](?:AWSAccessKeyId|AccessKeyId)=)[^&\s]+/giu,
  /((?:^|[^A-Za-z0-9_])(?:X-Amz-Signature|X-Amz-Credential|X-Amz-Security-Token|AWSAccessKeyId|AccessKeyId|Signature)=)[^&\s]+/giu,
  /((?:^|[^A-Za-z0-9_])(?:X-Amz-Signature|X-Amz-Credential|X-Amz-Security-Token|AWSAccessKeyId|AccessKeyId|Signature)["']?\s*[:=]\s*["']?)[^&"',\s}]+/giu,
  /((?:^|[^A-Za-z0-9_])(?:accessKeyId|access_key_id|awsAccessKeyId|aws_access_key_id)["']?\s*[:=]\s*["']?)[^&"',\s}]+/giu,
  /((?:secretAccessKey|secret_access_key|aws_secret_access_key)["']?\s*[:=]\s*["']?)[^"',\s}]+/giu,
  /((?:sessionToken|session_token|aws_session_token)["']?\s*[:=]\s*["']?)[^"',\s}]+/giu,
  /(aws_access_key_id\s*=\s*)[^\n\r]+/giu,
  /(aws_secret_access_key\s*=\s*)[^\n\r]+/giu,
  /(token\s*=\s*)[^\n\r]+/giu,
];

export function redact(value: unknown): string {
  const serialized = typeof value === "string" ? value : safeJson(value);
  return SECRET_PATTERNS.reduce(
    (current, pattern) => current.replace(pattern, "$1[REDACTED]"),
    serialized,
  );
}

export function redactOptionalText(value: unknown): string | undefined {
  const trimmed = normalizeOptionalTrimmedString(value);
  return trimmed === undefined ? undefined : redact(trimmed);
}

export function redactText(value: unknown): string {
  return typeof value === "string" ? redact(value.trim()) : "";
}

export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.username) {
      parsed.username = "[REDACTED]";
    }
    if (parsed.password) {
      parsed.password = "[REDACTED]";
    }
    for (const key of parsed.searchParams.keys()) {
      if (isSensitiveUrlParam(key)) {
        parsed.searchParams.set(key, "[REDACTED]");
      }
    }
    return parsed.toString();
  } catch {
    return redactUrlFallback(url);
  }
}

function redactUrlFallback(url: string): string {
  return redact(url)
    .replace(/\/\/[^/@\s]+@/gu, "//[REDACTED]@")
    .replace(
      /((?:^|[?&#\s])[^=&\s]*(?:signature|credential|token|authorization|access.?key|secret|password)[^=&\s]*=)[^&\s]+/giu,
      "$1[REDACTED]",
    );
}

function isSensitiveUrlParam(key: string): boolean {
  return /signature|credential|token|authorization|access.?key|secret|password/iu.test(key);
}

function safeJson(value: unknown): string {
  if (value instanceof Error) {
    return value.stack ?? value.message;
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}
