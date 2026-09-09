import { REPORT_DETAIL_PREVIEW_LIMIT } from "../../shared/constants.js";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  createReadStream,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  unlinkSync,
  openSync,
  closeSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { OperationDetail, OperationId, OperationReport } from "../../shared/types.js";
import { isMissingFileError } from "../storage/fsErrors.js";
import { normalizeOperationDetails } from "./reportPersistenceRestoredDetails.js";

/** Complete details stay on disk; the runtime and renderer keep a bounded preview. */
export class OperationReportArchive {
  private prepared = false;

  constructor(private directory?: string) {}

  /** Migrate older inline histories without appending duplicate results after an interrupted boot. */
  compactLegacyReports(reports: OperationReport[]): OperationReport[] {
    return reports.map((report) => {
      if (report.detailsArchived || report.details.length <= REPORT_DETAIL_PREVIEW_LIMIT)
        return report;
      if (!this.directory) this.directory = mkdtempSync(join(tmpdir(), "bucky-reports-"));
      mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      const target = this.path(report.id);
      const temporary = `${target}.migration`;
      const fd = openSync(temporary, "w", 0o600);
      try {
        for (const rawDetail of report.details) {
          const detail = normalizeOperationDetails([rawDetail])[0];
          if (!detail) throw new Error("Cannot migrate an invalid operation detail.");
          writeFileSync(fd, `${JSON.stringify(detail)}\n`);
        }
      } finally {
        closeSync(fd);
      }
      renameSync(temporary, target);
      return {
        ...report,
        details: report.details.slice(0, REPORT_DETAIL_PREVIEW_LIMIT),
        detailsArchived: true,
      };
    });
  }

  append(id: OperationId, detail: OperationDetail): void {
    const normalized = normalizeOperationDetails([detail])[0];
    if (!normalized) throw new Error("Cannot archive an invalid operation detail.");
    if (!this.directory) this.directory = mkdtempSync(join(tmpdir(), "bucky-reports-"));
    if (!this.prepared) {
      mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      this.prepared = true;
    }
    appendFileSync(this.path(id), `${JSON.stringify(normalized)}\n`, { mode: 0o600 });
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
