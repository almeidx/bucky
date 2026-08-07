/* @vitest-environment happy-dom */
import { act } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  renderController,
  resetControllerStores,
} from "./useBrowserRequestControllerTestHelpers.js";

describe("useBrowserRequestController request invalidation", () => {
  afterEach(resetControllerStores);

  it("invalidates competing requests when direct jumps begin", () => {
    const { result } = renderController();
    let pageList: ReturnType<typeof result.current.pageList.beginPageListRequest>;
    let loadAll: ReturnType<typeof result.current.loadAll.beginLoadAllRequest>;
    let tabActivation: ReturnType<typeof result.current.tabActivation.beginTabActivationRequest>;
    let objectDetails: ReturnType<typeof result.current.objectDetails.beginObjectDetailsLoad>;
    act(() => {
      pageList = result.current.pageList.beginPageListRequest("refresh");
      loadAll = result.current.loadAll.beginLoadAllRequest(2);
      tabActivation = result.current.tabActivation.beginTabActivationRequest();
      objectDetails = result.current.objectDetails.beginObjectDetailsLoad();
    });

    expect(result.current.pageList.isCurrentPageListRequest(pageList!)).toBe(true);
    expect(result.current.loadAll.isCurrentLoadAllRequest(loadAll!)).toBe(true);
    expect(result.current.tabActivation.isCurrentTabActivationRequest(tabActivation!)).toBe(true);
    expect(result.current.objectDetails.isCurrentObjectDetailsLoad(objectDetails!)).toBe(true);

    act(() => {
      result.current.directJump.beginDirectJumpRequest();
    });

    expect(result.current.pageList.isCurrentPageListRequest(pageList!)).toBe(false);
    expect(result.current.loadAll.isCurrentLoadAllRequest(loadAll!)).toBe(false);
    expect(result.current.tabActivation.isCurrentTabActivationRequest(tabActivation!)).toBe(false);
    expect(result.current.objectDetails.isCurrentObjectDetailsLoad(objectDetails!)).toBe(false);
  });

  it("invalidates load-all and tab activation requests when page listing begins", () => {
    const { result } = renderController();
    let loadAll: ReturnType<typeof result.current.loadAll.beginLoadAllRequest>;
    let tabActivation: ReturnType<typeof result.current.tabActivation.beginTabActivationRequest>;
    act(() => {
      loadAll = result.current.loadAll.beginLoadAllRequest(2);
      tabActivation = result.current.tabActivation.beginTabActivationRequest();
    });

    expect(result.current.loadAll.isCurrentLoadAllRequest(loadAll!)).toBe(true);
    expect(result.current.tabActivation.isCurrentTabActivationRequest(tabActivation!)).toBe(true);

    act(() => {
      result.current.pageList.beginPageListRequest("refresh");
    });

    expect(result.current.loadAll.isCurrentLoadAllRequest(loadAll!)).toBe(false);
    expect(result.current.tabActivation.isCurrentTabActivationRequest(tabActivation!)).toBe(false);
  });

  it("exposes purpose-specific request ids for preview and load-all pages", () => {
    const { result } = renderController();

    expect(result.current.objectDetails.nextPreviewRequestId()).toBe("preview-1");
    expect(result.current.loadAll.nextLoadAllPageRequestId()).toBe("load-all-2");
    expect(result.current.objectDetails.nextPreviewRequestId()).toBe("preview-3");
  });
});
