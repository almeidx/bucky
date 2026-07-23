import { describe, expect, it, vi } from "vitest";
import {
  bucket,
  connectionId,
  createHarness,
  key,
  objectDetails,
  type HeadObject,
} from "./objectDetailsLoadActionsTestHelpers.js";

describe("objectDetailsLoadActions success", () => {
  it("loads details into the inspector and marks the bucket verified", async () => {
    const details = objectDetails();
    const harness = createHarness({
      headObject: vi.fn<HeadObject>(async () => details),
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key, true),
    ).resolves.toBe(details);

    expect(harness.headObject).toHaveBeenCalledWith(connectionId, bucket, key, true);
    expect(harness.setInspector).toHaveBeenCalledWith(details);
    expect(harness.setObjectDetailsRequest).toHaveBeenNthCalledWith(1, {
      bucket,
      connectionId,
      key,
      requestId: 1,
      status: "loading",
    });
    expect(harness.request).toBeUndefined();
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith(bucket, "verified");
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });

  it("checks current request identity before writing successful details", async () => {
    const isCurrentObjectDetailsLoad = vi.fn<(requestId: number) => boolean>(() => true);
    const harness = createHarness({ isCurrentObjectDetailsLoad });

    await harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key);

    expect(isCurrentObjectDetailsLoad).toHaveBeenCalledWith(1);
    expect(harness.setInspector).toHaveBeenCalledWith(objectDetails());
    expect(harness.request).toBeUndefined();
  });
});
