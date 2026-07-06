import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter direct jump S3 URI inputs", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("rejects malformed s3 URI direct jumps with empty bucket segments before provider calls", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.directJump("conn" as ConnectionId, "bucket", "s3:///folder"),
    ).rejects.toThrow("S3 URI bucket must not be empty.");

    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects s3 URI direct-jump bucket segments that decode to path separators", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.directJump("conn" as ConnectionId, "bucket", "s3://reports%2Farchive/folder"),
    ).rejects.toThrow("S3 URI bucket must not contain path separators.");

    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
