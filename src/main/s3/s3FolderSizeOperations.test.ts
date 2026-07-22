import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, FolderSizeInput } from "../../shared/types.js";
import { calculateFolderSizeOperation, type FolderSizeHost } from "./s3FolderSizeOperations.js";

describe("calculateFolderSizeOperation", () => {
  it("sums object sizes from a recursive prefix listing", async () => {
    const host: FolderSizeHost = {
      listObjectsRecursive: vi.fn<FolderSizeHost["listObjectsRecursive"]>(async function* () {
        yield { key: "logs/a.txt", size: 100 };
        yield { key: "logs/b.txt", size: 250 };
        yield { key: "logs/unknown.txt" };
      }),
    };

    await expect(calculateFolderSizeOperation(host, input())).resolves.toEqual({
      bucket: "bucket",
      prefix: "logs/",
      objectCount: 3,
      totalBytes: 350,
    });
    expect(host.listObjectsRecursive).toHaveBeenCalledWith("conn", "bucket", "logs/", {});
  });
});

function input(): FolderSizeInput {
  return {
    connectionId: "conn" as ConnectionId,
    bucket: "bucket",
    prefix: "logs/",
  };
}
