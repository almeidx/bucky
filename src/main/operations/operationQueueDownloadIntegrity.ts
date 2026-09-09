import { createHash } from "node:crypto";
import type { FileHandle } from "node:fs/promises";
import { integrityDecision, isSinglePartMd5Etag } from "../../shared/modelIntegrity.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";

export async function verifyDownload(
  file: FileHandle,
  etag: string | undefined,
  expectedLength: number | undefined,
  checksum: Record<string, string | undefined> | undefined,
  discard: () => Promise<void>,
): Promise<void> {
  const actual = await file.stat();
  if (expectedLength !== undefined && actual.size !== expectedLength) {
    throw new Error(
      "Downloaded byte count " + actual.size + " did not match expected " + expectedLength + ".",
    );
  }
  const decision = integrityDecision({ etag, checksum });
  if (decision === "checksum") {
    const result = await verifyAdditionalChecksum(file, checksum!);
    if (!result.ok) {
      await discard();
      throw new Error("Downloaded file failed " + result.algorithm + " checksum verification.");
    }
    return;
  }
  if (decision !== "single-part-md5" || !isSinglePartMd5Etag(etag)) {
    return;
  }
  const digest = await hashFile(file, "md5", "hex");
  const expected = etag?.replaceAll('"', "").toLowerCase();
  if (digest !== expected) {
    await discard();
    throw new Error("Downloaded file failed single-part MD5 ETag verification.");
  }
}

async function verifyAdditionalChecksum(
  file: FileHandle,
  checksum: Record<string, string | undefined>,
): Promise<{ ok: true } | { ok: false; algorithm: string }> {
  const checks = [
    ["sha256", checksum.sha256] as const,
    ["sha1", checksum.sha1] as const,
    ["crc32c", checksum.crc32c] as const,
    ["crc32", checksum.crc32] as const,
  ].filter((entry): entry is [DownloadChecksumAlgorithm, string] => Boolean(entry[1]));
  for (const [algorithm, expected] of checks) {
    const actual = await checksumFile(file, algorithm);
    if (actual !== expected) {
      return { ok: false, algorithm };
    }
  }
  return { ok: true };
}

type DownloadChecksumAlgorithm = "sha256" | "sha1" | "crc32c" | "crc32";

async function checksumFile(
  file: FileHandle,
  algorithm: DownloadChecksumAlgorithm,
): Promise<string> {
  if (algorithm === "sha256" || algorithm === "sha1") {
    return hashFile(file, algorithm, "base64");
  }
  const table = algorithm === "crc32c" ? CRC32C_TABLE : CRC32_TABLE;
  let crc = 0xffffffff;
  for await (const chunk of readFileChunks(file)) {
    const buffer = chunk as Buffer;
    for (const byte of buffer) {
      crc = (crc >>> 8) ^ table[(crc ^ byte) & 0xff]!;
    }
  }
  const result = Buffer.allocUnsafe(4);
  result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 0);
  return result.toString("base64");
}

async function hashFile(
  file: FileHandle,
  algorithm: "md5" | "sha1" | "sha256",
  encoding: "hex" | "base64",
): Promise<string> {
  const hash = createHash(algorithm);
  for await (const chunk of readFileChunks(file)) hash.update(chunk);
  return hash.digest(encoding);
}

async function* readFileChunks(file: FileHandle): AsyncGenerator<Buffer> {
  let position = 0;
  while (true) {
    const buffer = Buffer.allocUnsafe(64 * 1024);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, position);
    if (bytesRead === 0) return;
    position += bytesRead;
    yield buffer.subarray(0, bytesRead);
  }
}

export function definedDownloadChecksum(
  input: Record<string, unknown>,
): Record<string, string> | undefined {
  const entries: [string, string][] = [];
  for (const [key, value] of Object.entries(input)) {
    const checksum = normalizeOptionalTrimmedString(value);
    if (checksum) {
      entries.push([key, checksum]);
    }
  }
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function makeCrcTable(polynomial: number): readonly number[] {
  const table: number[] = [];
  for (let byte = 0; byte < 256; byte += 1) {
    let crc = byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ polynomial : crc >>> 1;
    }
    table.push(crc >>> 0);
  }
  return table;
}

const CRC32_TABLE = makeCrcTable(0xedb88320);
const CRC32C_TABLE = makeCrcTable(0x82f63b78);
