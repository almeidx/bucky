import type { FileHandle } from "node:fs/promises";
import { type Mock, describe, expect, it, vi } from "vitest";
import { fsyncDirectory } from "./operationQueueDownloadTransferFile.js";

const openMock = vi.hoisted(() => vi.fn<(path: string) => Promise<FileHandle>>());

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, open: openMock };
});

type HandleStub = {
  close: Mock<() => Promise<void>>;
  sync: Mock<() => Promise<void>>;
};

function makeHandle(failing?: "sync" | "close"): HandleStub {
  return {
    close: vi.fn<() => Promise<void>>(async () => {
      if (failing === "close") {
        throw new Error("directory close failed");
      }
    }),
    sync: vi.fn<() => Promise<void>>(async () => {
      if (failing === "sync") {
        throw new Error("directory sync failed");
      }
    }),
  };
}

describe("fsyncDirectory best-effort durability", () => {
  it.each([
    { failing: undefined, name: "the directory handle syncs and closes cleanly" },
    { failing: "sync" as const, name: "the directory sync fails" },
    { failing: "close" as const, name: "the directory handle close fails" },
  ])("never rejects when $name", async (row) => {
    const handle = makeHandle(row.failing);
    openMock.mockResolvedValue(handle as unknown as FileHandle);

    await expect(fsyncDirectory("/downloads")).resolves.toBeUndefined();

    expect(handle.sync).toHaveBeenCalledTimes(1);
    expect(handle.close).toHaveBeenCalledTimes(1);
  });

  it("never rejects when the directory handle cannot be opened", async () => {
    openMock.mockRejectedValue(new Error("directory open failed"));

    await expect(fsyncDirectory("/downloads")).resolves.toBeUndefined();
  });
});
