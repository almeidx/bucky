import { describe, expect, it } from "vitest";
import {
  requestLifecycleStore,
  resetRequestLifecycle,
  setLoadAllRequest,
  setObjectDetailsRequest,
  setPageListRequest,
  setPreviewRequest,
} from "./requestLifecycleStore.js";
import {
  requestLifecycleStore as requestLifecycleStoreSource,
  resetRequestLifecycle as resetRequestLifecycleSource,
  setLoadAllRequest as setLoadAllRequestSource,
  setObjectDetailsRequest as setObjectDetailsRequestSource,
  setPageListRequest as setPageListRequestSource,
  setPreviewRequest as setPreviewRequestSource,
} from "./requestLifecycleStoreCore.js";
import {
  useLoadAllRequest,
  useObjectDetailsRequest,
  usePageListRequest,
  usePreviewRequest,
  useRequestLifecycleState,
} from "./requestLifecycleSelectors.js";
import {
  useLoadAllRequest as useLoadAllRequestBarrel,
  useObjectDetailsRequest as useObjectDetailsRequestBarrel,
  usePageListRequest as usePageListRequestBarrel,
  usePreviewRequest as usePreviewRequestBarrel,
  useRequestLifecycleState as useRequestLifecycleStateBarrel,
} from "./requestLifecycleStore.js";

describe("requestLifecycleStore barrel", () => {
  it("keeps core action exports stable", () => {
    expect(requestLifecycleStore).toBe(requestLifecycleStoreSource);
    expect(resetRequestLifecycle).toBe(resetRequestLifecycleSource);
    expect(setLoadAllRequest).toBe(setLoadAllRequestSource);
    expect(setObjectDetailsRequest).toBe(setObjectDetailsRequestSource);
    expect(setPageListRequest).toBe(setPageListRequestSource);
    expect(setPreviewRequest).toBe(setPreviewRequestSource);
  });

  it("keeps selector exports stable", () => {
    expect(useRequestLifecycleStateBarrel).toBe(useRequestLifecycleState);
    expect(useLoadAllRequestBarrel).toBe(useLoadAllRequest);
    expect(useObjectDetailsRequestBarrel).toBe(useObjectDetailsRequest);
    expect(usePageListRequestBarrel).toBe(usePageListRequest);
    expect(usePreviewRequestBarrel).toBe(usePreviewRequest);
  });
});
