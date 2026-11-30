import { createHash } from "node:crypto";
import type { FileHandle } from "node:fs/promises";

export interface DownloadIntegrityMetadata {
	checksumType?: string;
	checksum?: Record<string, string | undefined>;
}

const FULL_OBJECT_CHECKSUM_PATTERNS = {
	// Require canonical base64, including zero padding bits, before comparing text.
	sha256: /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/u,
	sha1: /^[A-Za-z0-9+/]{26}[AEIMQUYcgkosw048]=$/u,
	crc32c: /^[A-Za-z0-9+/]{5}[AQgw]==$/u,
	crc32: /^[A-Za-z0-9+/]{5}[AQgw]==$/u,
};

type DownloadChecksumAlgorithm = keyof typeof FULL_OBJECT_CHECKSUM_PATTERNS;

export function integrityDecision(
	headers: DownloadIntegrityMetadata,
):
	| { type: "checksum"; checksums: { algorithm: DownloadChecksumAlgorithm; expected: string }[] }
	| { type: "length-only" } {
	const checksums: { algorithm: DownloadChecksumAlgorithm; expected: string }[] = [];
	// Composite checksums require the original part boundaries. Missing/unknown types
	// and malformed values do not establish a digest of the completed file either.
	// https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity-upload.html
	if (headers.checksumType === "FULL_OBJECT") {
		for (const algorithm of Object.keys(FULL_OBJECT_CHECKSUM_PATTERNS) as DownloadChecksumAlgorithm[]) {
			const expected = headers.checksum?.[algorithm];
			if (expected && FULL_OBJECT_CHECKSUM_PATTERNS[algorithm].test(expected)) {
				checksums.push({ algorithm, expected });
			}
		}
	}
	if (checksums.length > 0) {
		return { type: "checksum", checksums };
	}
	// ETags remain opaque object identities: their hex shape does not prove MD5
	// provenance (for example, SSE-KMS/SSE-C and directory bucket objects).
	return { type: "length-only" };
}

export async function verifyDownload(
	file: FileHandle,
	expectedLength: number | undefined,
	metadata: DownloadIntegrityMetadata,
	discard: () => Promise<void>,
): Promise<"checksum" | "length-only"> {
	const actual = await file.stat();
	if (expectedLength !== undefined && actual.size !== expectedLength) {
		throw new Error("Downloaded byte count " + actual.size + " did not match expected " + expectedLength + ".");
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

async function checksumFile(file: FileHandle, algorithm: DownloadChecksumAlgorithm): Promise<string> {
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
