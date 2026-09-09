/* oxlint-disable vitest/require-mock-type-parameters */
import { Readable } from "node:stream";
import { vi } from "vitest";
import type { DownloadPartialRegistry } from "./operationQueueDownloadPartFiles.js";

export {
  connectionId,
  makeAdapter,
  makeLogger,
  waitForCondition,
  waitForReport,
} from "./operationQueueTestUtils.js";

export function failingReadable(): Readable {
  let step = 0;
  const stream = new Readable({
    read() {
      if (step === 0) {
        step = 1;
        this.push(Buffer.from("hel"));
        return;
      }
      if (step === 1) {
        step = 2;
        this.destroy(new Error("network drop"));
      }
    },
  });
  return stream;
}

export function hangingReadable(): Readable {
  let emitted = false;
  return new Readable({
    read() {
      if (emitted) {
        return;
      }
      emitted = true;
      this.push(Buffer.from("hel"));
    },
  });
}

export function makePartialRegistry(): DownloadPartialRegistry {
  return {
    register: vi.fn<DownloadPartialRegistry["register"]>(async () => undefined),
    unregister: vi.fn<DownloadPartialRegistry["unregister"]>(async () => undefined),
  };
}
