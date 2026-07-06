import type { MutableValueRef } from "./appStoreLifecycleTypes.js";

export interface MountedAppStoreSetterOptions {
  appUiMountedRef: MutableValueRef<boolean>;
  bucketListMountedRef: MutableValueRef<boolean>;
  objectDetailsMountedRef: MutableValueRef<boolean>;
  objectPageMountedRef: MutableValueRef<boolean>;
}
