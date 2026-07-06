import { describe, expect, it } from "vitest";
import { buildBrowserViewModel } from "./browserViewModelState.js";
import {
  browserConnection,
  browserObjectPage,
  browserTab,
} from "./browserViewModelStateTestHelpers.js";

describe("browser view model empty state", () => {
  it("derives empty refresh affordances from active location and page state", () => {
    expect(
      buildBrowserViewModel({
        activeTab: browserTab(),
        connections: [browserConnection()],
        page: browserObjectPage([], { status: "Refresh to load." }),
      }),
    ).toMatchObject({ canRefreshEmptyState: true, emptyRefreshLabel: "Refresh to load" });
    expect(
      buildBrowserViewModel({
        activeTab: browserTab(),
        connections: [browserConnection()],
        page: browserObjectPage([], { status: "List failed." }),
      }),
    ).toMatchObject({ canRefreshEmptyState: true, emptyRefreshLabel: "Retry refresh" });
    expect(
      buildBrowserViewModel({
        activeTab: browserTab({ bucket: undefined }),
        connections: [browserConnection()],
        page: browserObjectPage([], { status: "List failed." }),
      }),
    ).toMatchObject({ canRefreshEmptyState: false });
    expect(
      buildBrowserViewModel({
        activeTab: browserTab(),
        connections: [browserConnection()],
        page: browserObjectPage([], { status: "End of prefix." }),
      }),
    ).toMatchObject({ canRefreshEmptyState: false });
    expect(
      buildBrowserViewModel({
        activeTab: browserTab(),
        connections: [browserConnection()],
        page: browserObjectPage([], { loading: true, status: "Loading..." }),
      }),
    ).toMatchObject({ canRefreshEmptyState: false });
  });
});
