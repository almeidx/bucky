import { appendFile, chmod, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { nowIso } from "../shared/model.js";
import type { DiagnosticEntry } from "../shared/types.js";
import type { AppPaths } from "./paths.js";
import { redact, redactUrl } from "./redaction.js";

const MAX_LOG_BYTES = 2 * 1024 * 1024;
const MAX_LOG_FILES = 5;
const ROTATED_LOG_FILE_PATTERN = /^bucky\.(\d+)\.log$/u;

interface RotatedLogFile {
  name: string;
  index: number;
}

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
    const diagnostic: DiagnosticEntry = {
      id: `diag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`,
      at: nowIso(),
      connectionId: entry.connectionId,
      bucket: redactOptionalString(entry.bucket),
      operation: redactString(entry.operation),
      endpoint: redactOptionalUrl(entry.endpoint),
      region: redactOptionalString(entry.region),
      httpStatus: normalizeHttpStatus(entry.httpStatus),
      providerRequestId: redactOptionalString(entry.providerRequestId),
      retryCount: normalizeNonNegativeInteger(entry.retryCount),
      durationMs: normalizeNonNegativeNumber(entry.durationMs),
      message: redactString(entry.message),
      raw: redactOptionalString(entry.raw),
    };
    this.diagnostics.unshift(diagnostic);
    this.diagnostics.splice(200);
    void this.write("warn", diagnostic.message, diagnostic.raw).catch(() => undefined);
    return diagnostic;
  }

  private async write(level: "warn" | "debug", message: string, detail?: unknown): Promise<void> {
    await this.rotateIfNeeded();
    const line = `${nowIso()} ${level.toUpperCase()} ${redact(message)} ${detail === undefined ? "" : redact(detail)}\n`;
    await appendFile(this.logFile, line, { mode: 0o600 });
    await repairFileMode(this.logFile);
  }

  private async rotateIfNeeded(): Promise<void> {
    try {
      const current = await stat(this.logFile);
      await repairFileMode(this.logFile);
      if (current.size < MAX_LOG_BYTES) {
        return;
      }
    } catch {
      return;
    }
    for (let index = MAX_LOG_FILES - 1; index >= 1; index -= 1) {
      const from = join(this.paths.logDir, `bucky.${index}.log`);
      const to = join(this.paths.logDir, `bucky.${index + 1}.log`);
      try {
        if (index === MAX_LOG_FILES - 1) {
          await unlink(to).catch(() => undefined);
        }
        await repairFileMode(from);
        await rename(from, to);
      } catch {
        // Missing rotated files are fine.
      }
    }
    await rename(this.logFile, join(this.paths.logDir, "bucky.1.log")).catch(() => undefined);
    const files = await readdir(this.paths.logDir).catch(() => []);
    const rotatedFiles = files
      .flatMap(parseRotatedLogFile)
      .sort((left, right) => left.index - right.index);
    for (const file of rotatedFiles.slice(MAX_LOG_FILES)) {
      await unlink(join(this.paths.logDir, file.name)).catch(() => undefined);
    }
  }
}

async function repairFileMode(path: string): Promise<void> {
  try {
    const file = await stat(path);
    if (file.isFile()) {
      await chmod(path, 0o600);
    }
  } catch {
    // Logging must continue even when permission repair is unavailable.
  }
}

function parseRotatedLogFile(name: string): RotatedLogFile[] {
  const match = ROTATED_LOG_FILE_PATTERN.exec(name);
  if (!match) {
    return [];
  }
  return [{ name, index: Number(match[1]) }];
}

function redactString(value: unknown): string {
  return typeof value === "string" ? redact(value) : "";
}

function redactOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return redact(trimmed);
}

function redactOptionalUrl(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return redactUrl(trimmed).replaceAll("%5BREDACTED%5D", "[REDACTED]");
}

function normalizeHttpStatus(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 100 || value > 599) {
    return undefined;
  }
  return value;
}

function normalizeNonNegativeInteger(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    return undefined;
  }
  return value;
}

function normalizeNonNegativeNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return value;
}
