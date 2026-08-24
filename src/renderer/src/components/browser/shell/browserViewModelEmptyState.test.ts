import { describe, expect, it } from "vitest";
import { buildBrowserViewModel } from "./browserViewModelState.js";
import {
  browserConnection,
  browserObjectPage,
  browserTab,
  browserViewObjectRows,
} from "./browserViewModelStateTestHelpers.js";

describe("browser view model empty state", () => {
  it("presents an unbound tab with its existing status and sidebar guidance", () => {
    expect(
      buildBrowserViewModel({
        activeTab: browserTab({ bucket: undefined, connectionId: undefined }),
        connections: [browserConnection()],
        page: browserObjectPage([], { status: "Choose a connection." }),
      }).emptyState,
    ).toEqual({
      description: "Select a connection in the sidebar to browse its buckets and objects.",
      kind: "unbound",
      title: "Choose a connection.",
    });
  });

  it("keeps connection-shell guidance distinct from its operational status", () => {
    expect(
      buildBrowserViewModel({
        activeTab: browserTab({ bucket: undefined }),
        connections: [browserConnection()],
        page: browserObjectPage([], { status: "Choose a bucket." }),
      }).emptyState,
    ).toEqual({
      description: "Choose a bucket from Navigation to browse its objects.",
      kind: "prefix",
    });
  });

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
    expect(
      buildBrowserViewModel({
        activeTab: browserTab(),
        connections: [browserConnection()],
        page: browserObjectPage([], { loading: true, status: "Refreshing objects." }),
      }),
    ).toMatchObject({ canRefreshEmptyState: true, emptyRefreshLabel: "Retry refresh" });
  });

  it("distinguishes no loaded-row filter matches from a genuinely empty prefix", () => {
    expect(
      buildBrowserViewModel({
        activeTab: browserTab({ filterText: "missing" }),
        connections: [browserConnection()],
        page: browserObjectPage(browserViewObjectRows()),
      }).emptyState,
    ).toEqual({
      description:
        "Filtering applies only to loaded rows. Clear the filter to show the rows currently loaded.",
      kind: "filtered",
      title: "No matches in loaded rows",
    });

    expect(
      buildBrowserViewModel({
        activeTab: browserTab({ filterText: "missing" }),
        connections: [browserConnection()],
        page: browserObjectPage([], { status: "End of prefix." }),
      }).emptyState,
    ).toEqual({ description: "End of prefix.", kind: "prefix" });
  });
});
