import {
  setDraggingUpload as setDraggingUploadState,
  setOpeningBucket as setOpeningBucketState,
  setStartupError as setStartupErrorState,
  setSwitchingConnectionId as setSwitchingConnectionIdState,
  setTestingConnectionId as setTestingConnectionIdState,
} from "../../state/appUiStore.js";
import {
  setBucketListNotice as setBucketListNoticeState,
  setBuckets as setBucketsState,
} from "../../state/bucketListStore.js";
import {
  setInspector as setInspectorState,
  setPreview as setPreviewState,
} from "../../state/objectDetailsStore.js";
import { setObjectPage as setObjectPageState } from "../../state/objectPageStore.js";
import { createMountedStoreSetter } from "./appStoreLifecycleMountedSetter.js";
import type { MountedAppStoreSetterOptions } from "./appStoreLifecycleSetterTypes.js";
import type { AppStoreSetters } from "./appStoreLifecycleTypes.js";

export function createMountedAppStoreSetters({
  appUiMountedRef,
  bucketListMountedRef,
  objectDetailsMountedRef,
  objectPageMountedRef,
}: MountedAppStoreSetterOptions): AppStoreSetters {
  return {
    setBucketListNotice: createMountedStoreSetter(bucketListMountedRef, setBucketListNoticeState),
    setBuckets: createMountedStoreSetter(bucketListMountedRef, setBucketsState),
    setDraggingUpload: createMountedStoreSetter(appUiMountedRef, setDraggingUploadState),
    setInspector: createMountedStoreSetter(objectDetailsMountedRef, setInspectorState),
    setObjectPage: createMountedStoreSetter(objectPageMountedRef, setObjectPageState),
    setOpeningBucket: createMountedStoreSetter(appUiMountedRef, setOpeningBucketState),
    setPreview: createMountedStoreSetter(objectDetailsMountedRef, setPreviewState),
    setStartupError: createMountedStoreSetter(appUiMountedRef, setStartupErrorState),
    setSwitchingConnectionId: createMountedStoreSetter(
      appUiMountedRef,
      setSwitchingConnectionIdState,
    ),
    setTestingConnectionId: createMountedStoreSetter(appUiMountedRef, setTestingConnectionIdState),
  };
}
