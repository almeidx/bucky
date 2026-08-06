import type { StoredSafeStorageSecret } from "../../shared/types.js";

const SAFE_STORAGE_CIPHERTEXT_VERSION = 1;

export function encodeSafeStorageCiphertext(ciphertext: Buffer): StoredSafeStorageSecret {
  return {
    version: SAFE_STORAGE_CIPHERTEXT_VERSION,
    ciphertext: ciphertext.toString("base64"),
  };
}

export function normalizeSafeStorageCiphertext(
  value: unknown,
): StoredSafeStorageSecret | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const candidate = value as Partial<StoredSafeStorageSecret>;
  if (candidate.version !== SAFE_STORAGE_CIPHERTEXT_VERSION) {
    return undefined;
  }
  const ciphertext = candidate.ciphertext;
  if (typeof ciphertext !== "string" || !ciphertext || ciphertext.trim() !== ciphertext) {
    return undefined;
  }
  const decoded = Buffer.from(ciphertext, "base64");
  if (!decoded.length || decoded.toString("base64") !== ciphertext) {
    return undefined;
  }
  return { version: SAFE_STORAGE_CIPHERTEXT_VERSION, ciphertext };
}

export function decodeSafeStorageCiphertext(value: unknown): Buffer | undefined {
  const normalized = normalizeSafeStorageCiphertext(value);
  return normalized ? Buffer.from(normalized.ciphertext, "base64") : undefined;
}
