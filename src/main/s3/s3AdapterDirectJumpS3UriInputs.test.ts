import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter direct jump S3 URI inputs", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it.each([
    {
      label: "empty bucket segments",
      input: "s3:///folder",
      message: "S3 URI bucket must not be empty.",
    },
    {
      label: "bucket segments that decode to path separators",
      input: "s3://reports%2Farchive/folder",
      message: "S3 URI bucket must not contain path separators.",
    },
  ])(
    "rejects s3 URI direct jumps with $label before provider calls",
    async ({ input, message }) => {
      const adapter = await createAdapter();

      await expect(adapter.directJump("conn" as ConnectionId, "bucket", input)).rejects.toThrow(
        message,
      );

      expect(awsMock.send).not.toHaveBeenCalled();
    },
  );
});
