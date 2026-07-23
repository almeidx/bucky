import { describe, expect, it, vi } from "vitest";
import {
  bucket,
  connectionId,
  createHarness,
  key,
  normalizedError,
  objectPage,
  type HeadObject,
} from "./objectDetailsLoadActionsTestHelpers.js";

describe("objectDetailsLoadActions failures", () => {
  it("marks provider-wide object detail failures on the bucket and object page", async () => {
    const error = normalizedError("network", "The provider is offline.");
    const harness = createHarness({
      headObject: vi.fn<HeadObject>(async () => {
        throw error;
      }),
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
    ).resolves.toBeUndefined();

    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.request).toEqual({
      bucket,
      connectionId,
      key,
      message: "The provider is offline.",
      requestId: 1,
      status: "error",
    });
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith(bucket, "error", error);
    expect(harness.page).toEqual({
      ...objectPage(),
      loading: false,
      status: "The provider is offline.",
    });
  });

  it("surfaces generic object detail failures without marking bucket status", async () => {
    const harness = createHarness({
      headObject: vi.fn<HeadObject>(async () => {
        throw "provider closed stream";
      }),
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
    ).resolves.toBeUndefined();

    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.request).toEqual({
      bucket,
      connectionId,
      key,
      message: "Object details failed.",
      requestId: 1,
      status: "error",
    });
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.page).toEqual({
      ...objectPage(),
      loading: false,
      status: "Object details failed.",
    });
  });

  it("surfaces object-local normalized failures without marking bucket status", async () => {
    const error = normalizedError("access-denied", "The object is private.");
    const harness = createHarness({
      headObject: vi.fn<HeadObject>(async () => {
        throw error;
      }),
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
    ).resolves.toBeUndefined();

    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.request).toEqual({
      bucket,
      connectionId,
      key,
      message: "The object is private.",
      requestId: 1,
      status: "error",
    });
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.page).toEqual({
      ...objectPage(),
      loading: false,
      status: "The object is private.",
    });
  });
});
