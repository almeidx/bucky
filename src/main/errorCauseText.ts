export function errorCauseText(cause: unknown): string {
  if (!cause) {
    return "";
  }
  if (cause instanceof Error) {
    const code =
      "code" in cause && typeof cause.code === "string"
        ? ` ${(cause as { code: string }).code}`
        : "";
    return `${cause.name} ${cause.message}${code} ${errorCauseText(cause.cause)}`;
  }
  if (typeof cause === "object") {
    const nestedCause = cause as { cause?: unknown; code?: unknown; message?: unknown };
    const code = "code" in nestedCause ? String(nestedCause.code ?? "") : "";
    const message = "message" in nestedCause ? String(nestedCause.message ?? "") : "";
    return `${code} ${message} ${errorCauseText(nestedCause.cause)}`;
  }
  return String(cause);
}
