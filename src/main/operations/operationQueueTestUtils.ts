import type { Readable } from "node:stream";
import { vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { OperationQueue } from "./operationQueue.js";

const DEFAULT_WAIT_TIMEOUT_MS = 5000;

interface WaitOptions {
  timeoutMs?: number;
  label?: string;
}

function hasTerminalReport(queue: OperationQueue, id: string): boolean {
  const report = queue.reports.find((item) => item.id === id);
  return Boolean(report && ["succeeded", "failed", "canceled", "skipped"].includes(report.status));
}

export async function waitForReport(
  queue: OperationQueue,
  id: string,
  options: WaitOptions = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS;
  if (hasTerminalReport(queue, id)) {
    return;
  }
  await new Promise<void>((resolve, reject) => {
    let unsubscribe: () => void = () => undefined;
    const timer = setTimeout(() => {
      unsubscribe();
      const status = queue.reports.find((item) => item.id === id)?.status ?? "no report";
      const label = options.label ? ` (${options.label})` : "";
      reject(
        new Error(
          `waitForReport${label} timed out after ${timeoutMs}ms for "${id}"; last status: ${status}`,
        ),
      );
    }, timeoutMs);
    const finishWhenTerminal = (): void => {
      if (!hasTerminalReport(queue, id)) {
        return;
      }
      clearTimeout(timer);
      unsubscribe();
      resolve();
    };
    unsubscribe = queue.onChange(finishWhenTerminal);
    finishWhenTerminal();
  });
}

export async function waitForCondition(
  fn: () => boolean,
  options: WaitOptions = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;
  while (!fn()) {
    if (Date.now() > deadline) {
      const label = options.label ? ` (${options.label})` : "";
      throw new Error(`waitForCondition${label} timed out after ${timeoutMs}ms`);
    }
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

export const connectionId = "conn" as ConnectionId;

export function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

export async function drainReadable(readable: Readable): Promise<void> {
  for await (const _chunk of readable) {
    // drain stream
  }
}

export function makeLogger(): Logger {
  return {
    warn: vi.fn<Logger["warn"]>(),
  } as unknown as Logger;
}
