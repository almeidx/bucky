import { chmod, readdir, rename, stat, unlink } from "node:fs/promises";
import { join } from "node:path";

const MAX_LOG_BYTES = 2 * 1024 * 1024;
const MAX_LOG_FILES = 5;
const ROTATED_LOG_FILE_PATTERN = /^bucky\.(\d+)\.log$/u;

interface RotatedLogFile {
  name: string;
  index: number;
}

export async function rotateLogIfNeeded(input: { logDir: string; logFile: string }): Promise<void> {
  try {
    const current = await stat(input.logFile);
    await repairLogFileMode(input.logFile);
    if (current.size < MAX_LOG_BYTES) {
      return;
    }
  } catch {
    return;
  }
  for (let index = MAX_LOG_FILES - 1; index >= 1; index -= 1) {
    const from = join(input.logDir, `bucky.${index}.log`);
    const to = join(input.logDir, `bucky.${index + 1}.log`);
    try {
      if (index === MAX_LOG_FILES - 1) {
        await unlink(to).catch(() => undefined);
      }
      await repairLogFileMode(from);
      await rename(from, to);
    } catch {
      // Missing rotated files are fine.
    }
  }
  await rename(input.logFile, join(input.logDir, "bucky.1.log")).catch(() => undefined);
  const files = await readdir(input.logDir).catch(() => []);
  const rotatedFiles = files
    .flatMap(parseRotatedLogFile)
    .sort((left, right) => left.index - right.index);
  for (const file of rotatedFiles.slice(MAX_LOG_FILES)) {
    await unlink(join(input.logDir, file.name)).catch(() => undefined);
  }
}

export async function repairLogFileMode(path: string): Promise<void> {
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
