import type { MutableValueRef } from "./appStoreLifecycleTypes.js";

export function createMountedStoreSetter<TArgs extends unknown[]>(
  mountedRef: MutableValueRef<boolean>,
  setter: (...args: TArgs) => void,
): (...args: TArgs) => void {
  return (...args) => {
    if (!mountedRef.current) {
      return;
    }
    setter(...args);
  };
}
