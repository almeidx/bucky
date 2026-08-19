import type {
  BucketSummary,
  ConnectionId,
  HeadObjectDetails,
  ObjectRow,
  PreviewResult,
  TabId,
} from "../../../../shared/types.js";
import { resetAppUi } from "../../state/appUiStore.js";
import { resetBucketList } from "../../state/bucketListStore.js";
import { resetObjectDetails } from "../../state/objectDetailsStore.js";
import { resetObjectPage } from "../../state/objectPageStore.js";
import { createMountedAppStoreSetters } from "./appStoreLifecycleSetters.js";
import type { MountedAppStoreSetterOptions } from "./appStoreLifecycleSetterTypes.js";
import type { AppStoreSetters, MutableValueRef } from "./appStoreLifecycleTypes.js";

export const lifecycleConnectionId = "connection-1" as ConnectionId;
export const lifecycleTabId = "tab-1" as TabId;

export const lifecycleBucket: BucketSummary = {
  manuallyPinned: false,
  name: "example-backups",
  status: "verified",
};

export const lifecycleInspector: HeadObjectDetails = {
  bucket: "example-backups",
  escapedKey: "manifest.json",
  key: "manifest.json",
  metadata: { owner: "ops" },
  s3Uri: "s3://example-backups/manifest.json",
};

export const lifecyclePreview: PreviewResult = {
  bytesFetched: 12,
  kind: "text",
  text: '{"ok":true}',
  title: "manifest.json",
};

export const lifecycleObjectRow: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};

export interface AppStoreLifecycleSettersHarnessOptions {
  appUiMounted?: boolean;
  bucketListMounted?: boolean;
  objectDetailsMounted?: boolean;
  objectPageMounted?: boolean;
}

export function resetMountedAppStoreDomains(): void {
  resetAppUi();
  resetBucketList();
  resetObjectDetails();
  resetObjectPage();
}

export function applyAllLifecycleSetterUpdates(setters: AppStoreSetters): void {
  setters.setStartupError("Snapshot IPC failed.");
  setters.setTestingConnectionId(lifecycleConnectionId);
  setters.setSwitchingConnectionId(lifecycleConnectionId);
  setters.setOpeningBucket({
    bucket: lifecycleBucket.name,
    connectionId: lifecycleConnectionId,
    tabId: lifecycleTabId,
  });
  setters.setDraggingUpload(true);
  setters.setBuckets([lifecycleBucket]);
  setters.setBucketListNotice({ kind: "loading", message: "Loading buckets." });
  setters.setInspector(lifecycleInspector);
  setters.setPreview(lifecyclePreview);
  setters.setObjectPage((current) => ({
    ...current,
    fullyLoaded: true,
    rows: [lifecycleObjectRow],
    status: "Loaded prefix.",
  }));
}

export function createAppStoreLifecycleSettersHarness(
  options: AppStoreLifecycleSettersHarnessOptions = {},
) {
  const appUiMountedRef = mountedRef(options.appUiMounted);
  const bucketListMountedRef = mountedRef(options.bucketListMounted);
  const objectDetailsMountedRef = mountedRef(options.objectDetailsMounted);
  const objectPageMountedRef = mountedRef(options.objectPageMounted);
  const setters = createMountedAppStoreSetters({
    appUiMountedRef,
    bucketListMountedRef,
    objectDetailsMountedRef,
    objectPageMountedRef,
  } satisfies MountedAppStoreSetterOptions);

  return {
    refs: {
      appUiMountedRef,
      bucketListMountedRef,
      objectDetailsMountedRef,
      objectPageMountedRef,
    },
    setters,
  };
}

function mountedRef(value = true): MutableValueRef<boolean> {
  return { current: value };
}
