import { appendFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { nowIso } from "../../shared/modelDefaults.js";
import type { DiagnosticEntry } from "../../shared/types.js";
import { normalizeDiagnosticEntry } from "./loggerDiagnostics.js";
import { repairLogFileMode, rotateLogIfNeeded } from "./loggerRotation.js";
import type { AppPaths } from "../app/paths.js";
import { redact } from "../security/redaction.js";

export interface WarningLogger {
  warn(message: string, detail?: unknown): Promise<void> | void;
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
  private readonly logFile: string;
  private verbose = false;

  constructor(private readonly paths: AppPaths) {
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
    const crashFile = join(this.paths.logDir, `crash-${Date.now()}-${randomUUID()}.log`);
    await writeFile(crashFile, redact(error), { mode: 0o600 });
    await this.warn("Crash log written", { crashFile });
    return crashFile;
  }

  addDiagnostic(entry: Omit<DiagnosticEntry, "id" | "at">): DiagnosticEntry {
    const diagnostic = normalizeDiagnosticEntry(entry);
    this.diagnostics.unshift(diagnostic);
    this.diagnostics.splice(200);
    void this.write("warn", diagnostic.message, diagnostic.raw).catch(() => undefined);
    return diagnostic;
  }

  private async write(level: "warn" | "debug", message: string, detail?: unknown): Promise<void> {
    await rotateLogIfNeeded({ logDir: this.paths.logDir, logFile: this.logFile });
    const line = `${nowIso()} ${level.toUpperCase()} ${redact(message)} ${detail === undefined ? "" : redact(detail)}\n`;
    await appendFile(this.logFile, line, { mode: 0o600 });
    await repairLogFileMode(this.logFile);
  }
}
