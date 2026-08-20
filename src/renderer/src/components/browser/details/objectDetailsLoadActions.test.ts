import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, HeadObjectDetails } from "../../../../../shared/types.js";
import { createObjectDetailsInspectorActions } from "./useObjectDetailsActions.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
import { createHarness } from "./objectDetailsLoadActionsHarness.js";
import {
  activeTabForSource,
  bucket,
  connectionId,
  key,
  normalizedError,
  objectDetails,
  objectPage,
  source,
} from "./objectDetailsLoadActionsTestFixtures.js";
import type { HeadObject } from "./objectDetailsLoadActionsTestTypes.js";

type Harness = ReturnType<typeof createHarness>;
type HarnessOptions = Parameters<typeof createHarness>[0];

function resolvingHeadObject(): HeadObject {
  return vi.fn<HeadObject>(async () => objectDetails());
}

function throwingHeadObject(thrown: unknown): HeadObject {
  return vi.fn<HeadObject>(async () => {
    throw thrown;
  });
}

const providerOffline = normalizedError("network", "The provider is offline.");
const objectPrivate = normalizedError("access-denied", "The object is private.");

const failureCases = [
  {
    label: "marks provider-wide object detail failures on the bucket and object page",
    thrown: providerOffline,
    message: "The provider is offline.",
    bucketStatusCalls: [[bucket, "error", providerOffline]],
  },
  {
    label: "surfaces generic object detail failures without marking bucket status",
    thrown: "provider closed stream",
    message: "Object details failed.",
    bucketStatusCalls: [],
  },
  {
    label: "surfaces object-local normalized failures without marking bucket status",
    thrown: objectPrivate,
    message: "The object is private.",
    bucketStatusCalls: [],
  },
];

const guardCases: Array<{
  label: string;
  options: () => HarnessOptions;
  load: (harness: Harness) => Promise<HeadObjectDetails | undefined>;
}> = [
  {
    label: "ignores stale detail load responses",
    options: () => ({
      headObject: resolvingHeadObject(),
      isCurrentObjectDetailsLoad: () => false,
    }),
    load: (harness) => harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
  },
  {
    label: "ignores responses after the expected source changes",
    options: () => ({
      activeTab: activeTabForSource({ prefix: "archive/" }),
      headObject: resolvingHeadObject(),
    }),
    load: (harness) =>
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key, false, source()),
  },
  {
    label: "ignores stale detail load failures",
    options: () => ({
      headObject: throwingHeadObject(providerOffline),
      isCurrentObjectDetailsLoad: () => false,
    }),
    load: (harness) => harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
  },
  {
    label: "ignores failures after the expected source changes",
    options: () => ({
      activeTab: activeTabForSource({ prefix: "archive/" }),
      headObject: throwingHeadObject(providerOffline),
    }),
    load: (harness) =>
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key, false, source()),
  },
];

describe("objectDetailsLoadActions", () => {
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

  it.each(failureCases)("$label", async ({ thrown, message, bucketStatusCalls }) => {
    const harness = createHarness({ headObject: throwingHeadObject(thrown) });

    await expect(
      harness.actions.loadObjectDetailsForLocation(connectionId, bucket, key),
    ).resolves.toBeUndefined();

    expect(harness.setInspector).not.toHaveBeenCalled();
    expect(harness.request).toEqual({
      bucket,
      connectionId,
      key,
      message,
      requestId: 1,
      status: "error",
    });
    expect(harness.updateVisibleBucketStatus.mock.calls).toEqual(bucketStatusCalls);
    expect(harness.page).toEqual({ ...objectPage(), loading: false, status: message });
  });

  it.each(guardCases)("$label", async ({ options, load }) => {
    const harness = createHarness(options());

    await expect(load(harness)).resolves.toBeUndefined();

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

  it.each([
    { label: "loads inspector details for the active bucket tab", withTags: true },
    { label: "uses the non-tagged inspector load by default", withTags: undefined },
  ])("$label", async ({ withTags }) => {
    const loadObjectDetailsForLocation = vi.fn<LoadObjectDetailsForLocation>();
    const actions = createObjectDetailsInspectorActions({
      latestActiveTab: activeTabForSource,
      loadObjectDetailsForLocation,
    });

    await actions.loadInspector(key, withTags);

    expect(loadObjectDetailsForLocation).toHaveBeenCalledWith(
      connectionId,
      bucket,
      key,
      withTags ?? false,
    );
  });

  it("ignores non-bucket active tabs", async () => {
    const loadObjectDetailsForLocation = vi.fn<LoadObjectDetailsForLocation>();

    for (const activeTab of [
      undefined,
      activeTabForSource({ bucket: undefined }),
      activeTabForSource({ connectionId: undefined }),
    ] satisfies Array<BrowseTabState | undefined>) {
      const actions = createObjectDetailsInspectorActions({
        latestActiveTab: () => activeTab,
        loadObjectDetailsForLocation,
      });

      await actions.loadInspector(key);
    }

    expect(loadObjectDetailsForLocation).not.toHaveBeenCalled();
  });
});
