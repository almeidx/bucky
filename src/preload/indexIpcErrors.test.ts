/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BuckyApi } from "./api.js";
import {
  electronMock,
  loadPreloadApi,
  resetPreloadTestHarness,
  restorePreloadTestEnvironment,
} from "./indexTestHarness.js";
import { NORMALIZED_IPC_ERROR_PREFIX } from "../shared/constants.js";
import type { NormalizedError } from "../shared/types.js";

describe("preload bridge IPC errors", () => {
  beforeEach(() => {
    resetPreloadTestHarness();
  });

  afterEach(() => {
    restorePreloadTestEnvironment();
  });

  it("deserializes structured normalized IPC errors", async () => {
    const api = await loadPreloadApi();
    const normalized: NormalizedError = {
      category: "network",
      title: "Network error",
      message: "Provider offline.",
      hint: "Check the endpoint and network connection.",
    };
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce(
      new Error(
        `Error invoking remote method 'prefix:list': ${NORMALIZED_IPC_ERROR_PREFIX}${JSON.stringify(
          normalized,
        )}`,
      ),
    );

    await expect(
      api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]),
    ).rejects.toEqual(normalized);
  });

  it("preserves ordinary IPC errors without normalized payloads", async () => {
    const api = await loadPreloadApi();
    const error = new Error("plain failure");
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce(error);

    await expect(
      api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]),
    ).rejects.toBe(error);
  });

  it("preserves primitive IPC rejections without normalized payloads", async () => {
    const api = await loadPreloadApi();
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce("plain failure");

    await expect(
      api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]),
    ).rejects.toBe("plain failure");
  });

  it("preserves IPC errors with malformed normalized payloads", async () => {
    const api = await loadPreloadApi();
    const error = new Error(
      `Error invoking remote method 'prefix:list': ${NORMALIZED_IPC_ERROR_PREFIX}{not-json`,
    );
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce(error);

    await expect(
      api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]),
    ).rejects.toBe(error);
  });
});
