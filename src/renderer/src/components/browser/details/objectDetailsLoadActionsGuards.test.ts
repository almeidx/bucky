import { describe, expect, it, vi } from "vitest";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import {
  activeTabForSource,
  bucket,
  connectionId,
  createHarness,
  key,
  normalizedError,
  objectDetails,
  source,
  type HeadObject,
} from "./objectDetailsLoadActionsTestHelpers.js";

describe("objectDetailsLoadActions guards", () => {
  it("ignores stale detail load responses", async () => {
    const harness = createHarness({
      headObject: vi.fn<HeadObject>(async () => objectDetails()),
      isCurrentObjectDetailsLoad: () => false,
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
    ).resolves.toBeUndefined();

    expect(harness.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.request).toBeUndefined();
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });

  it("ignores responses after the expected source changes", async () => {
    const harness = createHarness({
      activeTab: activeTabForSource({ prefix: "archive/" }),
      headObject: vi.fn<HeadObject>(async () => objectDetails()),
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key, false, source()),
    ).resolves.toBeUndefined();

    expect(harness.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.request).toBeUndefined();
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });

  it("ignores detail loads superseded by newer overlapping requests", async () => {
    const staleDetails: HeadObjectDetails = {
      ...objectDetails(),
      key: "stale.json",
      escapedKey: "stale.json",
      s3Uri: `s3://${bucket}/stale.json`,
    };
    const currentDetails: HeadObjectDetails = {
      ...objectDetails(),
      key: "current.json",
      escapedKey: "current.json",
      s3Uri: `s3://${bucket}/current.json`,
    };
    let resolveStale!: (details: HeadObjectDetails) => void;
    let resolveCurrent!: (details: HeadObjectDetails) => void;
    const harness = createHarness({
      headObject: vi.fn<HeadObject>(
        async (_connectionId, _bucket, requestedKey) =>
          new Promise<HeadObjectDetails>((resolve) => {
            if (requestedKey === "stale.json") {
              resolveStale = resolve;
              return;
            }
            resolveCurrent = resolve;
          }),
      ),
      isCurrentObjectDetailsLoad: (requestId) => requestId === 2,
    });

    const staleLoad = harness.actions.loadObjectDetailsForLocation(
      connectionId,
      bucket,
      "stale.json",
    );
    const currentLoad = harness.actions.loadObjectDetailsForLocation(
      connectionId,
      bucket,
      "current.json",
    );

    resolveCurrent(currentDetails);
    await expect(currentLoad).resolves.toBe(currentDetails);
    resolveStale(staleDetails);
    await expect(staleLoad).resolves.toBeUndefined();

    expect(harness.setInspector).toHaveBeenCalledTimes(1);
    expect(harness.setInspector).toHaveBeenCalledWith(currentDetails);
    expect(harness.request).toBeUndefined();
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledTimes(1);
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith(bucket, "verified");
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });

  it("ignores stale detail load failures", async () => {
    const error = normalizedError("network", "The provider is offline.");
    const harness = createHarness({
      headObject: vi.fn<HeadObject>(async () => {
        throw error;
      }),
      isCurrentObjectDetailsLoad: () => false,
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
    ).resolves.toBeUndefined();

    expect(harness.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.request).toBeUndefined();
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });

  it("ignores failures after the expected source changes", async () => {
    const error = normalizedError("network", "The provider is offline.");
    const harness = createHarness({
      activeTab: activeTabForSource({ prefix: "archive/" }),
      headObject: vi.fn<HeadObject>(async () => {
        throw error;
      }),
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key, false, source()),
    ).resolves.toBeUndefined();

    expect(harness.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.request).toBeUndefined();
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });
});
