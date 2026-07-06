import { HeadBucketCommand, ListBucketsCommand } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import { listBucketsOperation } from "./s3BucketDiscoveryOperations.js";
import {
  commandNames,
  connectionId,
  makeHost,
  providerError,
} from "./s3BucketDiscoveryOperationsTestHarness.js";

describe("S3 bucket discovery operations", () => {
  it("lists discovered buckets and validates missing pinned buckets", async () => {
    const host = makeHost({
      pinnedBuckets: ["visible", "manual"],
      send: async (command) => {
        if (command instanceof ListBucketsCommand) {
          return {
            Buckets: [
              { Name: "visible", CreationDate: new Date("2026-07-01T00:00:00.000Z") },
              { Name: "" },
            ],
          };
        }
        if (command instanceof HeadBucketCommand) {
          return {};
        }
        throw new Error("unexpected command");
      },
    });

    await expect(listBucketsOperation(host, connectionId)).resolves.toEqual([
      {
        name: "visible",
        status: "verified",
        creationDate: "2026-07-01T00:00:00.000Z",
        manuallyPinned: false,
      },
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
    expect(commandNames(host)).toEqual(["ListBucketsCommand", "HeadBucketCommand"]);
  });

  it("falls back to pinned buckets when bucket discovery is access-denied", async () => {
    const host = makeHost({
      pinnedBuckets: ["manual"],
      send: async (command) => {
        if (command instanceof ListBucketsCommand) {
          throw providerError("AccessDenied", "ListBuckets denied", 403);
        }
        if (command instanceof HeadBucketCommand) {
          return {};
        }
        throw new Error("unexpected command");
      },
    });

    await expect(listBucketsOperation(host, connectionId)).resolves.toEqual([
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
    expect(host.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        operation: "list-buckets",
        message: "Bucket discovery failed; showing manually pinned buckets.",
        httpStatus: 403,
      }),
    );
  });

  it("does not fall back to pinned buckets for signature failures", async () => {
    const host = makeHost({
      pinnedBuckets: ["manual"],
      send: async (command) => {
        if (command instanceof ListBucketsCommand) {
          throw providerError("SignatureDoesNotMatch", "Bad signature", 403);
        }
        throw new Error("unexpected command");
      },
    });

    await expect(listBucketsOperation(host, connectionId)).rejects.toMatchObject({
      name: "SignatureDoesNotMatch",
    });
    expect(host.addDiagnostic).not.toHaveBeenCalled();
  });
});
