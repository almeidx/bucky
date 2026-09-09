import { createHash } from "node:crypto";
import type { FileHandle } from "node:fs/promises";
import {
  integrityDecision,
  type DownloadChecksumAlgorithm,
  type DownloadIntegrityMetadata,
} from "../../shared/modelIntegrity.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";

export async function verifyDownload(
  file: FileHandle,
  expectedLength: number | undefined,
  metadata: DownloadIntegrityMetadata,
  discard: () => Promise<void>,
): Promise<"checksum" | "length-only"> {
  const actual = await file.stat();
  if (expectedLength !== undefined && actual.size !== expectedLength) {
    throw new Error(
      "Downloaded byte count " + actual.size + " did not match expected " + expectedLength + ".",
    );
  }
  const decision = integrityDecision(metadata);
  if (decision.type === "length-only") {
    return decision.type;
  }
  for (const { algorithm, expected } of decision.checksums) {
    const actual = await checksumFile(file, algorithm);
    if (actual !== expected) {
      await discard();
      throw new Error("Downloaded file failed " + algorithm + " checksum verification.");
    }
  }
  return decision.type;
}

async function checksumFile(
  file: FileHandle,
  algorithm: DownloadChecksumAlgorithm,
): Promise<string> {
  if (algorithm === "sha256" || algorithm === "sha1") {
    return hashFile(file, algorithm);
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

async function hashFile(file: FileHandle, algorithm: "sha1" | "sha256"): Promise<string> {
  const hash = createHash(algorithm);
  for await (const chunk of readFileChunks(file)) hash.update(chunk);
  return hash.digest("base64");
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
