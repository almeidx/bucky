import type { CapabilityStatus } from "../../shared/types.js";

export interface CapabilityCache {
  get(): Promise<CapabilityStatus>;
  refresh(): Promise<CapabilityStatus>;
}

export function createCapabilityCache(load: () => Promise<CapabilityStatus>): CapabilityCache {
  let pending: Promise<CapabilityStatus> | undefined;
  const start = (): Promise<CapabilityStatus> => {
    const next = load();
    pending = next;
    next.catch(() => {
      if (pending === next) {
        pending = undefined;
      }
    });
    return next;
  };
  return {
    get: () => pending ?? start(),
    refresh: () => start(),
  };
}
