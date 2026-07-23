import { describe, expect, it, vi } from "vitest";
import { createHarness } from "./objectDetailsLoadActionsHarness.js";
import {
  activeTabForSource,
  bucket,
  connectionId,
  key,
  objectDetails,
  objectPage,
  source,
} from "./objectDetailsLoadActionsTestFixtures.js";
import type { HeadObject } from "./objectDetailsLoadActionsTestTypes.js";

describe("objectDetailsLoadActionsHarness", () => {
  it("keeps harness shape and default page stable", () => {
    const harness = createHarness();

    expect(Object.keys(harness).sort()).toEqual([
      "actions",
      "headObject",
      "page",
      "request",
      "setInspector",
      "setObjectDetailsRequest",
      "setObjectPage",
      "updateVisibleBucketStatus",
    ]);
    expect(harness.page).toEqual(objectPage());
  });

  it("uses default request wiring for object detail loads", async () => {
    const harness = createHarness();

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
    ).resolves.toEqual(objectDetails());

    expect(harness.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
    expect(harness.setInspector).toHaveBeenCalledWith(objectDetails());
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith(bucket, "verified");
  });

  it("merges API overrides with defaults", async () => {
    const details = { ...objectDetails(), size: 4096 };
    const headObject = vi.fn<HeadObject>(async () => details);
    const harness = createHarness({ headObject });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key, true),
    ).resolves.toBe(details);

    expect(headObject).toHaveBeenCalledWith(connectionId, bucket, key, true);
    expect(harness.setInspector).toHaveBeenCalledWith(details);
  });

  it("respects active-tab overrides when expected source checks run", async () => {
    const harness = createHarness({
      activeTab: activeTabForSource({ prefix: "archive/" }),
    });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key, false, source()),
    ).resolves.toBeUndefined();

    expect(harness.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
  });

  it("exposes live page state through the getter", () => {
    const harness = createHarness();

    harness.setObjectPage((current) => ({
      ...current,
      loading: false,
      status: "Details loaded.",
    }));

    expect(harness.page).toEqual({
      ...objectPage(),
      loading: false,
      status: "Details loaded.",
    });
  });

  it("passes incrementing detail request ids to current-load checks", async () => {
    const isCurrentObjectDetailsLoad = vi.fn<(requestId: number) => boolean>(() => false);
    const harness = createHarness({ isCurrentObjectDetailsLoad });

    await harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key);
    await harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key);

    expect(isCurrentObjectDetailsLoad).toHaveBeenNthCalledWith(1, 1);
    expect(isCurrentObjectDetailsLoad).toHaveBeenNthCalledWith(2, 2);
  });
});
