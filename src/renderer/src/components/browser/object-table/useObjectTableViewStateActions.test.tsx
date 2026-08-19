/* @vitest-environment happy-dom */
import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  makeObjectTableViewStateActionMocks,
  renderObjectTableViewStateActions,
  resetObjectTableViewStateActionStores,
  setObjectTableObjectPage,
  setObjectTableViewStateSnapshot,
} from "./useObjectTableViewStateActionsTestHarness.js";

describe("useObjectTableViewStateActions", () => {
  afterEach(() => {
    resetObjectTableViewStateActionStores();
  });

  it("updates view state directly when the current page is complete", async () => {
    const { requestLoadAll, updateViewState } = makeObjectTableViewStateActionMocks();
    setObjectTableViewStateSnapshot({
      sort: { column: "size", direction: "asc", complete: true },
    });
    setObjectTableObjectPage({ fullyLoaded: true, isTruncated: false });

    const { getActions } = renderObjectTableViewStateActions({
      requestLoadAll,
      updateViewState,
    });

    await getActions()?.requestSort("size");

    expect(updateViewState).toHaveBeenCalledWith(
      { sort: { column: "size", direction: "desc", complete: true } },
      "Sort update failed",
    );
    expect(requestLoadAll).not.toHaveBeenCalled();
  });

  it("routes truncated pages to load-all only while a bucket target is active", async () => {
    const withoutBucket = makeObjectTableViewStateActionMocks();
    setObjectTableViewStateSnapshot({ bucket: undefined });
    setObjectTableObjectPage({ fullyLoaded: false, isTruncated: true });

    await renderObjectTableViewStateActions(withoutBucket).getActions()?.requestSort("type");

    expect(withoutBucket.requestLoadAll).not.toHaveBeenCalled();
    expect(withoutBucket.updateViewState).not.toHaveBeenCalled();

    cleanup();
    const withBucket = makeObjectTableViewStateActionMocks();
    setObjectTableViewStateSnapshot({
      sort: { column: "name", direction: "asc", complete: false },
    });
    setObjectTableObjectPage({ fullyLoaded: false, isTruncated: true });

    await renderObjectTableViewStateActions(withBucket).getActions()?.requestSort("name");

    expect(withBucket.requestLoadAll).toHaveBeenCalledWith("sort", {
      column: "name",
      direction: "desc",
    });
    expect(withBucket.updateViewState).not.toHaveBeenCalled();
  });

  it("updates filter text through the view-state action runner", async () => {
    const { requestLoadAll, updateViewState } = makeObjectTableViewStateActionMocks();
    const { getActions } = renderObjectTableViewStateActions({
      requestLoadAll,
      updateViewState,
    });

    await getActions()?.updateFilterText("logs error");

    expect(updateViewState).toHaveBeenCalledWith(
      { filterText: "logs error" },
      "Filter update failed",
    );
  });
});
