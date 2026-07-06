/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NORMALIZED_IPC_ERROR_PREFIX } from "../../shared/constants.js";
import type { NormalizedError } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC prefix list failures", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("serializes normalized prefix list failures for Electron IPC", async () => {
    const { registerIpc } = await import("./ipc.js");
    const normalized: NormalizedError = {
      category: "network",
      title: "Network error",
      message: "Provider offline.",
      hint: "Check the endpoint and network connection.",
    };
    const listPrefix = vi.fn(async () => {
      throw normalized;
    });
    const context = {
      s3: {
        listPrefix,
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = getIpcHandler("prefix:list");

    const thrown = await (
      listHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          prefix: "",
        },
      ) as Promise<unknown>
    ).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(Error);
    const message = (thrown as Error).message;
    const prefixIndex = message.indexOf(NORMALIZED_IPC_ERROR_PREFIX);
    expect(prefixIndex).toBeGreaterThanOrEqual(0);
    expect(JSON.parse(message.slice(prefixIndex + NORMALIZED_IPC_ERROR_PREFIX.length))).toEqual(
      normalized,
    );
  });
});
