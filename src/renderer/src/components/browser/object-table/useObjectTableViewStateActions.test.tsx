/* @vitest-environment happy-dom */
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

  it("requests load-all sorting when the current bucket page is truncated", async () => {
    const { requestLoadAll, updateViewState } = makeObjectTableViewStateActionMocks();
    setObjectTableViewStateSnapshot({
      sort: { column: "name", direction: "asc", complete: false },
    });
    setObjectTableObjectPage({ fullyLoaded: false, isTruncated: true });

    const { getActions } = renderObjectTableViewStateActions({
      requestLoadAll,
      updateViewState,
    });

    await getActions()?.requestSort("name");

    expect(requestLoadAll).toHaveBeenCalledWith("sort", {
      column: "name",
      direction: "desc",
    });
    expect(updateViewState).not.toHaveBeenCalled();
  });

  it("does nothing for truncated pages without an active bucket target", async () => {
    const { requestLoadAll, updateViewState } = makeObjectTableViewStateActionMocks();
    setObjectTableViewStateSnapshot({ bucket: undefined });
    setObjectTableObjectPage({ fullyLoaded: false, isTruncated: true });

    const { getActions } = renderObjectTableViewStateActions({
      requestLoadAll,
      updateViewState,
    });

    await getActions()?.requestSort("type");

    expect(requestLoadAll).not.toHaveBeenCalled();
    expect(updateViewState).not.toHaveBeenCalled();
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
