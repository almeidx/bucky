import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { appUiStore } from "../../state/appUiStore.js";
import { bucketListStore } from "../../state/bucketListStore.js";
import { objectDetailsStore } from "../../state/objectDetailsStore.js";
import { INITIAL_OBJECT_PAGE_STATE, objectPageStore } from "../../state/objectPageStore.js";
import { createMountedAppStoreSetters } from "./appStoreLifecycleSetters.js";
import type { AppStoreSetters } from "./appStoreLifecycleTypes.js";
import {
  applyAllLifecycleSetterUpdates,
  createAppStoreLifecycleSettersHarness,
  lifecycleBucket,
  lifecycleConnectionId,
  lifecycleInspector,
  lifecycleObjectRow,
  lifecyclePreview,
  resetMountedAppStoreDomains,
} from "./appStoreLifecycleSettersTestHelpers.js";

describe("appStoreLifecycleSetters", () => {
  afterEach(resetMountedAppStoreDomains);

  it("keeps the mounted setter factory contract stable", () => {
    expectTypeOf<
      ReturnType<typeof createMountedAppStoreSetters>
    >().toEqualTypeOf<AppStoreSetters>();
  });

  it("forwards mounted updates to each TanStack-backed store action", () => {
    const setters = createAppStoreLifecycleSettersHarness().setters;

    applyAllLifecycleSetterUpdates(setters);

    expect(appUiStore.state).toEqual({
      draggingUpload: true,
      openingBucket: {
        bucket: lifecycleBucket.name,
        connectionId: lifecycleConnectionId,
        tabId: "tab-1",
      },
      startupError: "Snapshot IPC failed.",
      switchingConnectionId: lifecycleConnectionId,
      testingConnectionId: lifecycleConnectionId,
    });
    expect(bucketListStore.state).toEqual({
      bucketListNotice: { kind: "loading", message: "Loading buckets." },
      buckets: [lifecycleBucket],
    });
    expect(objectDetailsStore.state).toEqual({
      inspector: lifecycleInspector,
      preview: lifecyclePreview,
    });
    expect(objectPageStore.state).toEqual({
      fullyLoaded: true,
      isTruncated: false,
      loading: false,
      rows: [lifecycleObjectRow],
      status: "Loaded prefix.",
    });
  });

  it("ignores updates for unmounted store domains", () => {
    const setters = createAppStoreLifecycleSettersHarness({
      appUiMounted: false,
      bucketListMounted: true,
      objectDetailsMounted: false,
      objectPageMounted: true,
    }).setters;

    applyAllLifecycleSetterUpdates(setters);

    expect(appUiStore.state).toEqual({ draggingUpload: false });
    expect(bucketListStore.state.buckets).toEqual([lifecycleBucket]);
    expect(bucketListStore.state.bucketListNotice?.message).toBe("Loading buckets.");
    expect(objectDetailsStore.state).toEqual({});
    expect(objectPageStore.state.rows).toEqual([lifecycleObjectRow]);
    expect(objectPageStore.state.status).toBe("Loaded prefix.");
  });

  it("ignores all updates when every store domain is unmounted", () => {
    const setters = createAppStoreLifecycleSettersHarness({
      appUiMounted: false,
      bucketListMounted: false,
      objectDetailsMounted: false,
      objectPageMounted: false,
    }).setters;

    applyAllLifecycleSetterUpdates(setters);

    expect(appUiStore.state).toEqual({ draggingUpload: false });
    expect(bucketListStore.state).toEqual({ buckets: [] });
    expect(objectDetailsStore.state).toEqual({});
    expect(objectPageStore.state).toEqual(INITIAL_OBJECT_PAGE_STATE);
  });
});
