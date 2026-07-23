import { describe, expect, it, vi } from "vitest";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
import { createBrowserObjectDetailsCleanupActions } from "./browserObjectDetailsCleanupActions.js";

describe("browserObjectDetailsCleanupActions", () => {
  it("begins object detail loads, clears inspector state, and returns the request id", () => {
    const setInspector = vi.fn<(update: ObjectDetailsUpdater<HeadObjectDetails>) => void>();
    const setObjectDetailsRequest =
      vi.fn<(update: RequestUpdater<ObjectDetailsRequestState>) => void>();
    const actions = createBrowserObjectDetailsCleanupActions({
      beginObjectDetailsRequest: () => 42,
      invalidateObjectDetailsRequest: vi.fn<() => void>(),
      isCurrentObjectDetailsRequest: vi.fn<(requestId: number) => boolean>(),
      setInspector,
      setObjectDetailsRequest,
    });

    expect(actions.beginObjectDetailsLoad()).toBe(42);

    expect(setInspector).toHaveBeenCalledWith(undefined);
    expect(setObjectDetailsRequest).toHaveBeenCalledWith(undefined);
  });

  it("clears inspector state and invalidates object-detail requests", () => {
    const invalidateObjectDetailsRequest = vi.fn<() => void>();
    const setInspector = vi.fn<(update: ObjectDetailsUpdater<HeadObjectDetails>) => void>();
    const setObjectDetailsRequest =
      vi.fn<(update: RequestUpdater<ObjectDetailsRequestState>) => void>();
    const actions = createBrowserObjectDetailsCleanupActions({
      beginObjectDetailsRequest: vi.fn<() => number>(),
      invalidateObjectDetailsRequest,
      isCurrentObjectDetailsRequest: vi.fn<(requestId: number) => boolean>(),
      setInspector,
      setObjectDetailsRequest,
    });

    actions.clearInspectorDetails();

    expect(invalidateObjectDetailsRequest).toHaveBeenCalledOnce();
    expect(setInspector).toHaveBeenCalledWith(undefined);
    expect(setObjectDetailsRequest).toHaveBeenCalledWith(undefined);
  });

  it("proxies current object detail load checks", () => {
    const actions = createBrowserObjectDetailsCleanupActions({
      beginObjectDetailsRequest: vi.fn<() => number>(),
      invalidateObjectDetailsRequest: vi.fn<() => void>(),
      isCurrentObjectDetailsRequest: (requestId) => requestId === 7,
      setInspector: vi.fn<(update: ObjectDetailsUpdater<HeadObjectDetails>) => void>(),
      setObjectDetailsRequest: vi.fn<(update: RequestUpdater<ObjectDetailsRequestState>) => void>(),
    });

    expect(actions.isCurrentObjectDetailsLoad(7)).toBe(true);
    expect(actions.isCurrentObjectDetailsLoad(8)).toBe(false);
  });
});
