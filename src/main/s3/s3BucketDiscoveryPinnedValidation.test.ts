import { HeadBucketCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import { validatePinnedBucket } from "./s3BucketDiscoveryOperations.js";
import {
  commandNames,
  connectionId,
  makeHost,
  providerError,
} from "./s3BucketDiscoveryOperationsTestHarness.js";

describe("S3 bucket discovery pinned validation", () => {
  it("validates pinned buckets through minimal listing when HeadBucket is denied", async () => {
    const host = makeHost({
      send: async (command) => {
        if (command instanceof HeadBucketCommand) {
          throw providerError("AccessDenied", "HeadBucket denied", 403);
        }
        if (command instanceof ListObjectsV2Command) {
          return {};
        }
        throw new Error("unexpected command");
      },
    });

    await expect(validatePinnedBucket(host, connectionId, "manual")).resolves.toBe("verified");
    expect(commandNames(host)).toEqual(["HeadBucketCommand", "ListObjectsV2Command"]);
  });

  it("marks unreachable pinned buckets unverified", async () => {
    const host = makeHost({
      send: async () => {
        throw providerError("AccessDenied", "Denied", 403);
      },
    });

    await expect(validatePinnedBucket(host, connectionId, "manual")).resolves.toBe("unverified");
  });
});
