import { describe, expect, it } from "vitest";
import {
  requestLifecycleStore,
  resetRequestLifecycle,
  setLoadAllRequest,
  setPageListRequest,
  setPreviewRequest,
} from "./requestLifecycleStore.js";
import {
  requestLifecycleStore as requestLifecycleStoreSource,
  resetRequestLifecycle as resetRequestLifecycleSource,
  setLoadAllRequest as setLoadAllRequestSource,
  setPageListRequest as setPageListRequestSource,
  setPreviewRequest as setPreviewRequestSource,
} from "./requestLifecycleStoreCore.js";
import {
  useLoadAllRequest,
  usePageListRequest,
  usePreviewRequest,
  useRequestLifecycleState,
} from "./requestLifecycleSelectors.js";
import {
  useLoadAllRequest as useLoadAllRequestBarrel,
  usePageListRequest as usePageListRequestBarrel,
  usePreviewRequest as usePreviewRequestBarrel,
  useRequestLifecycleState as useRequestLifecycleStateBarrel,
} from "./requestLifecycleStore.js";

describe("requestLifecycleStore barrel", () => {
  it("keeps core action exports stable", () => {
    expect(requestLifecycleStore).toBe(requestLifecycleStoreSource);
    expect(resetRequestLifecycle).toBe(resetRequestLifecycleSource);
    expect(setLoadAllRequest).toBe(setLoadAllRequestSource);
    expect(setPageListRequest).toBe(setPageListRequestSource);
    expect(setPreviewRequest).toBe(setPreviewRequestSource);
  });

  it("keeps selector exports stable", () => {
    expect(useRequestLifecycleStateBarrel).toBe(useRequestLifecycleState);
    expect(useLoadAllRequestBarrel).toBe(useLoadAllRequest);
    expect(usePageListRequestBarrel).toBe(usePageListRequest);
    expect(usePreviewRequestBarrel).toBe(usePreviewRequest);
  });
});
