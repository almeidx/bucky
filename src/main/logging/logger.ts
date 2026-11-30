import { randomUUID } from "node:crypto";
import { appendFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { nowIso } from "../../shared/modelDefaults.js";
import type { DiagnosticEntry } from "../../shared/types.js";
import type { AppPaths } from "../app/paths.js";
import { normalizeHttpStatus, normalizeNonNegativeInteger, normalizeOptionalTrimmedString } from "../normalization.js";
import { redact, redactOptionalText, redactUrl } from "../security/redaction.js";
import { repairPrivateFileMode } from "../storage/privateFile.js";

const MAX_LOG_BYTES = 2 * 1024 * 1024;
const MAX_LOG_FILES = 5;
const MAX_DIAGNOSTICS = 200;
const ROTATED_LOG_FILE_PATTERN = /^bucky\.(\d+)\.log$/u;

export interface WarningLogger {
	warn: (message: string, detail?: unknown) => Promise<void> | void;
}

export function warnBestEffort(logger: WarningLogger, message: string, detail?: unknown): void {
	try {
		void Promise.resolve(logger.warn(message, detail)).catch(() => undefined);
	} catch {
		// Logging must never create a second failure path.
	}
}

export class Logger {
	readonly diagnostics: DiagnosticEntry[] = [];
	private readonly logDir: string;
	private readonly logFile: string;
	private verbose = false;

	constructor(paths: AppPaths) {
		this.logDir = paths.logDir;
		this.logFile = join(paths.logDir, "bucky.log");
	}

	setVerbose(value: boolean): void {
		this.verbose = value;
	}

	async warn(message: string, detail?: unknown): Promise<void> {
		await this.write("warn", message, detail);
	}

	async debug(message: string, detail?: unknown): Promise<void> {
		if (this.verbose) {
			await this.write("debug", message, detail);
		}
	}

	async crash(error: unknown): Promise<string> {
		const crashFile = join(this.logDir, `crash-${Date.now()}-${randomUUID()}.log`);
		await writeFile(crashFile, redact(error), { mode: 0o600 });
		await this.warn("Crash log written", { crashFile });
		return crashFile;
	}

	/** Diagnostics reach the renderer, so every field is redacted or range-checked here. */
	addDiagnostic(entry: Omit<DiagnosticEntry, "id" | "at">): DiagnosticEntry {
		const endpoint = normalizeOptionalTrimmedString(entry.endpoint);
		const diagnostic: DiagnosticEntry = {
			id: `diag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`,
			at: nowIso(),
			connectionId: entry.connectionId,
			bucket: redactOptionalText(entry.bucket),
			operation: typeof entry.operation === "string" ? redact(entry.operation) : "",
			// URLSearchParams percent-encodes the brackets of the redaction marker.
			endpoint: endpoint === undefined ? undefined : redactUrl(endpoint).replaceAll("%5BREDACTED%5D", "[REDACTED]"),
			region: redactOptionalText(entry.region),
			httpStatus: normalizeHttpStatus(entry.httpStatus),
			providerRequestId: redactOptionalText(entry.providerRequestId),
			retryCount: normalizeNonNegativeInteger(entry.retryCount),
			durationMs:
				typeof entry.durationMs === "number" && Number.isFinite(entry.durationMs) && entry.durationMs >= 0
					? entry.durationMs
					: undefined,
			message: typeof entry.message === "string" ? redact(entry.message) : "",
			raw: redactOptionalText(entry.raw),
		};
		this.diagnostics.unshift(diagnostic);
		this.diagnostics.splice(MAX_DIAGNOSTICS);
		void this.write("warn", diagnostic.message, diagnostic.raw).catch(() => undefined);
		return diagnostic;
	}

	private async write(level: "warn" | "debug", message: string, detail?: unknown): Promise<void> {
		await this.rotateIfOversized();
		const line = `${nowIso()} ${level.toUpperCase()} ${redact(message)} ${detail === undefined ? "" : redact(detail)}\n`;
		await appendFile(this.logFile, line, { mode: 0o600 });
		await repairPrivateFileMode(this.logFile);
	}

	/** Rotation is best effort: a log that cannot rotate keeps growing rather than losing lines. */
	private async rotateIfOversized(): Promise<void> {
		const current = await stat(this.logFile).catch(() => undefined);
		if (!current) {
			return;
		}
		await repairPrivateFileMode(this.logFile);
		if (current.size < MAX_LOG_BYTES) {
			return;
		}
		const rotated = (index: number): string => join(this.logDir, `bucky.${index}.log`);
		await unlink(rotated(MAX_LOG_FILES)).catch(() => undefined);
		for (let index = MAX_LOG_FILES - 1; index >= 1; index -= 1) {
			await repairPrivateFileMode(rotated(index));
			await rename(rotated(index), rotated(index + 1)).catch(() => undefined);
		}
		await rename(this.logFile, rotated(1)).catch(() => undefined);
		const names = await readdir(this.logDir).catch(() => []);
		const rotatedFiles = names
			.flatMap((name) => {
				const match = ROTATED_LOG_FILE_PATTERN.exec(name);
				return match ? [{ name, index: Number(match[1]) }] : [];
			})
			.sort((left, right) => left.index - right.index);
		for (const file of rotatedFiles.slice(MAX_LOG_FILES)) {
			await unlink(join(this.logDir, file.name)).catch(() => undefined);
		}
	}
}
