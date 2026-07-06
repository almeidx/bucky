import { describe, expect, it, vi } from "vitest";
import type { WarningLogger } from "../logging/logger.js";
import { OperationQueueRuntimeListeners } from "./operationQueueRuntimeListeners.js";

describe("operation queue runtime listeners", () => {
  it("notifies registered listeners and stops after unsubscribe", () => {
    const listeners = new OperationQueueRuntimeListeners(makeLogger());
    const first = vi.fn<() => void>();
    const second = vi.fn<() => void>();

    const unsubscribeFirst = listeners.onChange(first);
    listeners.onChange(second);

    listeners.emit();
    unsubscribeFirst();
    listeners.emit();

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it("warns best-effort and continues when a listener throws", () => {
    const logger = makeLogger();
    const listeners = new OperationQueueRuntimeListeners(logger);
    const error = new Error("subscriber crashed");
    const afterFailure = vi.fn<() => void>();

    listeners.onChange(() => {
      throw error;
    });
    listeners.onChange(afterFailure);

    expect(() => listeners.emit()).not.toThrow();
    expect(logger.warn).toHaveBeenCalledWith("Operation queue listener failed", error);
    expect(afterFailure).toHaveBeenCalledOnce();
  });
});

function makeLogger(): WarningLogger {
  return {
    warn: vi.fn<WarningLogger["warn"]>(),
  };
}
