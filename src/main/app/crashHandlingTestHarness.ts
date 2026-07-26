/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { CrashEvent, CrashProcessLike } from "./crashHandling.js";
import type { Logger } from "../logging/logger.js";

export function makeLogger(crashPath: string): Logger {
  return {
    crash: vi.fn(async () => crashPath),
    warn: vi.fn(async () => undefined),
  } as unknown as Logger;
}

export function makeProcess(): CrashProcessLike & {
  emit(event: CrashEvent, error: unknown): void;
} {
  const listeners = new Map<CrashEvent, (error: unknown) => void>();
  return {
    on(event, listener): void {
      listeners.set(event, listener);
    },
    emit(event, error): void {
      listeners.get(event)?.(error);
    },
  };
}

export async function nextTick(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
}
