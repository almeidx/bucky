import { detect } from "chardet";
import { decode } from "iconv-lite";
import { sanitizeControlText } from "../../shared/modelTextEscaping.js";

export function decodePreviewText(
  bytes: Buffer,
  contentType: string | undefined,
): string | undefined {
  const declaredCharset = charsetFromContentType(contentType);
  if (declaredCharset) {
    const decoded = decodePreviewTextWithEncoding(bytes, declaredCharset);
    if (decoded !== undefined) {
      return decoded;
    }
  }
  try {
    const detectedEncoding = normalizePreviewEncoding(detect(bytes));
    if (detectedEncoding) {
      const decoded = decodePreviewTextWithEncoding(bytes, detectedEncoding);
      if (decoded !== undefined) {
        return decoded;
      }
    }
  } catch {
    // Detection failures fall back to UTF-8 below.
  }
  return decodePreviewTextWithEncoding(bytes, "utf8");
}

function decodePreviewTextWithEncoding(bytes: Buffer, encoding: string): string | undefined {
  try {
    return sanitizeControlText(decode(bytes, encoding));
  } catch {
    return undefined;
  }
}

const CHARSET_PARAMETER_PATTERN = /(?:^|;)\s*charset\s*=\s*(?:"([^"]*)"|([^;]*))/iu;
const MAX_PREVIEW_ENCODING_LABEL_LENGTH = 64;

function charsetFromContentType(contentType: string | undefined): string | undefined {
  const match = CHARSET_PARAMETER_PATTERN.exec(contentType ?? "");
  if (!match) {
    return undefined;
  }
  return normalizePreviewEncoding(match[1] ?? match[2]);
}

function normalizePreviewEncoding(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const encoding = value.trim().toLowerCase();
  return encoding &&
    encoding.length <= MAX_PREVIEW_ENCODING_LABEL_LENGTH &&
    !hasControlCharacter(encoding)
    ? encoding
    : undefined;
}

function hasControlCharacter(value: string): boolean {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
}
