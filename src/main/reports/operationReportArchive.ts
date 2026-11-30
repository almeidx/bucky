import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, createReadStream, mkdirSync, mkdtempSync, readdirSync, unlinkSync } from "node:fs";
import { open, rename, rm, type FileHandle } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { REPORT_DETAIL_PREVIEW_LIMIT } from "../../shared/constants.js";
import type { OperationDetail, OperationId, OperationReport } from "../../shared/types.js";
import { isMissingFileError } from "../storage/fsErrors.js";
import { normalizeOperationDetails, normalizeOperationReport } from "./reportPersistenceNormalization.js";

/** Complete details stay on disk; the runtime and renderer keep a bounded preview. */
export class OperationReportArchive {
	private prepared = false;

	constructor(private directory?: string) {}

	/** Migrate older inline histories without appending duplicate results after an interrupted boot. */
	async compactLegacyReports(reports: OperationReport[]): Promise<OperationReport[]> {
		const compacted: OperationReport[] = [];
		for (const report of reports) {
			if (report.detailsArchived || report.details.length <= REPORT_DETAIL_PREVIEW_LIMIT) {
				compacted.push(report);
				continue;
			}
			if (!this.directory) this.directory = mkdtempSync(join(tmpdir(), "bucky-reports-"));
			mkdirSync(this.directory, { recursive: true, mode: 0o700 });
			const target = this.path(report.id);
			await replaceFile(`${target}.migration`, target, "w", async (output) => {
				for (const detail of report.details) {
					await output.writeFile(`${serializeDetail(detail, "Cannot migrate an invalid operation detail.")}\n`);
				}
			});
			compacted.push({
				...report,
				details: report.details.slice(0, REPORT_DETAIL_PREVIEW_LIMIT),
				detailsArchived: true,
			});
		}
		return compacted;
	}

	append(id: OperationId, detail: OperationDetail): void {
		const line = serializeDetail(detail, "Cannot archive an invalid operation detail.");
		if (!this.directory) this.directory = mkdtempSync(join(tmpdir(), "bucky-reports-"));
		if (!this.prepared) {
			mkdirSync(this.directory, { recursive: true, mode: 0o700 });
			this.prepared = true;
		}
		appendFileSync(this.path(id), `${line}\n`, { mode: 0o600 });
	}

	async *details(id: OperationId): AsyncGenerator<OperationDetail> {
		const input = createReadStream(this.path(id), { encoding: "utf8", highWaterMark: 16_384 });
		let pending = "";
		try {
			for await (const chunk of input) {
				pending += String(chunk);
				let newline = pending.indexOf("\n");
				while (newline !== -1) {
					const line = pending.slice(0, newline);
					pending = pending.slice(newline + 1);
					const detail = normalizeOperationDetails([JSON.parse(line)])[0];
					if (!detail) throw new Error("The operation report archive contains an invalid detail.");
					yield detail;
					newline = pending.indexOf("\n");
				}
			}
			if (pending) throw new Error("The operation report archive is incomplete.");
		} finally {
			input.destroy();
		}
	}

	remove(id: OperationId): void {
		if (!this.directory) return;
		try {
			unlinkSync(this.path(id));
		} catch (error) {
			if (!isMissingFileError(error)) throw error;
		}
	}

	prune(retainedIds: ReadonlySet<OperationId>): void {
		if (!this.directory) return;
		const retainedNames = new Set(
			[...retainedIds].map((id) => `${createHash("sha256").update(id).digest("hex")}.jsonl`),
		);
		try {
			for (const name of readdirSync(this.directory)) {
				if (/^[a-f0-9]{64}\.jsonl$/u.test(name) && !retainedNames.has(name)) {
					unlinkSync(join(this.directory, name));
				}
			}
		} catch (error) {
			if (!isMissingFileError(error)) throw error;
		}
	}

	private path(id: OperationId): string {
		if (!this.directory) throw new Error("The complete operation report is unavailable.");
		// Restored IDs are not paths and may originate in a manually edited state file.
		return join(this.directory, `${createHash("sha256").update(id).digest("hex")}.jsonl`);
	}
}

/**
 * Writes a finished report as one JSON document, streaming its details so a large archive is
 * never held in memory. The destination only ever holds a complete export.
 */
export async function exportOperationReport(
	report: OperationReport,
	archivedDetails: (id: OperationId) => AsyncIterable<OperationDetail>,
	chooseDestination: () => Promise<string | undefined>,
): Promise<void> {
	const normalized = normalizeOperationReport(report);
	if (!normalized) throw new Error("The operation report is invalid.");
	const { details: _details, detailsArchived: _detailsArchived, retryable: _retryable, ...header } = normalized;
	const details = report.detailsArchived
		? archivedDetails(report.id)
		: (async function* () {
				yield* normalized.details;
			})();
	const iterator = details[Symbol.asyncIterator]();
	try {
		// Open the source before the dialog so retention cannot remove an export in progress.
		let next = await iterator.next();
		const destination = await chooseDestination();
		if (!destination) return;
		const temporary = join(dirname(destination), `.${basename(destination)}.${randomUUID()}.tmp`);
		await replaceFile(temporary, destination, "wx", async (output) => {
			await output.writeFile(`${JSON.stringify(header).slice(0, -1)},"details":[`);
			let separator = "";
			let count = 0;
			while (!next.done) {
				const detail = serializeDetail(next.value, "The operation report contains an invalid detail.");
				await output.writeFile(`${separator}${detail}`);
				separator = ",";
				count += 1;
				next = await iterator.next();
			}
			if (report.detailsArchived && count !== report.itemCount) {
				throw new Error("The operation report archive is incomplete.");
			}
			await output.writeFile("]}\n");
		});
	} finally {
		await iterator.return?.();
	}
}

/** Details are validated and redacted one at a time on every way into or out of a file. */
function serializeDetail(detail: unknown, invalidMessage: string): string {
	const normalized = normalizeOperationDetails([detail])[0];
	if (!normalized) throw new Error(invalidMessage);
	return JSON.stringify(normalized);
}

/** Private to the user, and visible under its final name only once completely written. */
async function replaceFile(
	temporary: string,
	destination: string,
	flags: "w" | "wx",
	write: (output: FileHandle) => Promise<void>,
): Promise<void> {
	const output = await open(temporary, flags, 0o600);
	try {
		try {
			await write(output);
		} finally {
			await output.close();
		}
		await rename(temporary, destination);
	} finally {
		await rm(temporary, { force: true });
	}
}
