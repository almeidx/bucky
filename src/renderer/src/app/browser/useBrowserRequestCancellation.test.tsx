/* @vitest-environment happy-dom */
import { act } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { requestLifecycleStore } from "../../state/requestLifecycleStore.js";
import {
  renderController,
  resetControllerStores,
} from "./useBrowserRequestControllerTestHelpers.js";

describe("useBrowserRequestController cancellation state", () => {
  afterEach(resetControllerStores);

  it("marks canceling requests and ignores stale finishes", () => {
    const { result } = renderController();

    let firstPageList: ReturnType<typeof result.current.pageList.beginPageListRequest>;
    act(() => {
      firstPageList = result.current.pageList.beginPageListRequest("refresh");
    });
    act(() => {
      result.current.pageList.cancelPageListRequest();
    });
    expect(requestLifecycleStore.state.pageListRequest).toMatchObject({
      canceling: true,
      requestId: firstPageList!.requestId,
    });

    let secondPageList: ReturnType<typeof result.current.pageList.beginPageListRequest>;
    act(() => {
      secondPageList = result.current.pageList.beginPageListRequest("prefetch");
    });
    act(() => {
      result.current.pageList.finishPageListRequest(firstPageList!);
    });
    expect(requestLifecycleStore.state.pageListRequest).toMatchObject({
      canceling: false,
      requestId: secondPageList!.requestId,
    });

    let firstLoadAll: ReturnType<typeof result.current.loadAll.beginLoadAllRequest>;
    act(() => {
      firstLoadAll = result.current.loadAll.beginLoadAllRequest(3);
    });
    act(() => {
      result.current.loadAll.setLoadAllPageRequest(firstLoadAll, "load-all-1", 3);
      result.current.loadAll.cancelLoadAllRequest();
    });
    expect(requestLifecycleStore.state.loadAllRequest).toEqual({
      canceling: true,
      loadedCount: 3,
      requestId: "load-all-1",
    });

    let secondLoadAll: ReturnType<typeof result.current.loadAll.beginLoadAllRequest>;
    act(() => {
      secondLoadAll = result.current.loadAll.beginLoadAllRequest(5);
    });
    act(() => {
      result.current.loadAll.setLoadAllPageRequest(secondLoadAll, "load-all-2", 5);
      result.current.loadAll.finishLoadAllRequest(firstLoadAll!);
    });
    expect(requestLifecycleStore.state.loadAllRequest).toEqual({
      canceling: false,
      loadedCount: 5,
      requestId: "load-all-2",
    });
  });
});
