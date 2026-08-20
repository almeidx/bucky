import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { rm, stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { integrityDecision, isSinglePartMd5Etag } from "../../shared/modelIntegrity.js";
import { normalizeOptionalProviderString } from "../s3/s3ProviderValues.js";

export async function verifyDownload(
  path: string,
  etag: string | undefined,
  expectedLength: number | undefined,
  checksum?: Record<string, string | undefined>,
): Promise<void> {
  const actual = await stat(path);
  if (expectedLength !== undefined && actual.size !== expectedLength) {
    throw new Error(
      "Downloaded byte count " + actual.size + " did not match expected " + expectedLength + ".",
    );
  }
  const decision = integrityDecision({ etag, checksum });
  if (decision === "checksum") {
    const result = await verifyAdditionalChecksum(path, checksum!);
    if (!result.ok) {
      await rm(path, { force: true });
      throw new Error("Downloaded file failed " + result.algorithm + " checksum verification.");
    }
    return;
  }
  if (decision !== "single-part-md5" || !isSinglePartMd5Etag(etag)) {
    return;
  }
  const digest = await hashFile(path, "md5", "hex");
  const expected = etag?.replaceAll('"', "").toLowerCase();
  if (digest !== expected) {
    await rm(path, { force: true });
    throw new Error("Downloaded file failed single-part MD5 ETag verification.");
  }
}

async function verifyAdditionalChecksum(
  path: string,
  checksum: Record<string, string | undefined>,
): Promise<{ ok: true } | { ok: false; algorithm: string }> {
  const checks = [
    ["sha256", checksum.sha256] as const,
    ["sha1", checksum.sha1] as const,
    ["crc32c", checksum.crc32c] as const,
    ["crc32", checksum.crc32] as const,
  ].filter((entry): entry is [DownloadChecksumAlgorithm, string] => Boolean(entry[1]));
  for (const [algorithm, expected] of checks) {
    const actual = await checksumFile(path, algorithm);
    if (actual !== expected) {
      return { ok: false, algorithm };
    }
  }
  return { ok: true };
}

type DownloadChecksumAlgorithm = "sha256" | "sha1" | "crc32c" | "crc32";

async function checksumFile(path: string, algorithm: DownloadChecksumAlgorithm): Promise<string> {
  if (algorithm === "sha256" || algorithm === "sha1") {
    return hashFile(path, algorithm, "base64");
  }
  const table = algorithm === "crc32c" ? CRC32C_TABLE : CRC32_TABLE;
  let crc = 0xffffffff;
  for await (const chunk of createReadStream(path)) {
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
  path: string,
  algorithm: "md5" | "sha1" | "sha256",
  encoding: "hex" | "base64",
): Promise<string> {
  const hash = createHash(algorithm);
  await pipeline(createReadStream(path), hash);
  return hash.digest(encoding);
}

export function definedDownloadChecksum(
  input: Record<string, unknown>,
): Record<string, string> | undefined {
  const entries: [string, string][] = [];
  for (const [key, value] of Object.entries(input)) {
    const checksum = normalizeOptionalProviderString(value);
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
