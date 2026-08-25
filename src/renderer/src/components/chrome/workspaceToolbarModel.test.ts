import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../shared/types.js";
import { buildWorkspaceToolbarModel } from "./workspaceToolbarModel.js";

const tab: BrowseTabState = {
  bucket: "example-backups",
  connectionId: "connection-1" as ConnectionId,
  filterText: "manifest",
  historyBack: [
    { bucket: "example-backups", connectionId: "connection-1" as ConnectionId, prefix: "" },
  ],
  historyForward: [
    {
      bucket: "example-backups",
      connectionId: "connection-1" as ConnectionId,
      prefix: "archive/",
    },
  ],
  id: "tab-1" as TabId,
  loaded: true,
  prefix: "logs/",
  selectedKeys: [],
  selectedRowIds: [],
};

describe("workspaceToolbarModel", () => {
  it("builds enabled toolbar controls from a loaded active tab", () => {
    expect(
      buildWorkspaceToolbarModel({
        activeTab: tab,
        inspectorOpen: true,
        transferDrawerOpen: false,
      }),
    ).toEqual({
      backButton: {
        ariaLabel: "Back",
        disabled: false,
        tooltip: "Back",
      },
      createButton: {
        ariaLabel: "Create folder or text file",
        disabled: false,
        tooltip: "Create folder or text file",
      },
      filterText: "manifest",
      forwardButton: {
        ariaLabel: "Forward",
        disabled: false,
        tooltip: "Forward",
      },
      inspectorButton: {
        ariaLabel: "Hide inspector",
        disabled: false,
        pressed: true,
        tooltip: "Hide inspector",
      },
      pathContextKey: tab.id,
      pathValue: "logs/",
      refreshButton: {
        ariaLabel: "Refresh objects",
        busy: false,
        cancelable: false,
        disabled: false,
        tooltip: "Refresh objects",
      },
      transferButton: {
        ariaLabel: "Toggle transfers",
        disabled: false,
        pressed: false,
        tooltip: "Toggle transfers",
      },
      upButton: {
        ariaLabel: "Up",
        disabled: false,
        tooltip: "Up",
      },
      uploadButton: {
        ariaLabel: "Upload files or folders",
        disabled: false,
        tooltip: "Upload files or folders",
      },
    });
  });

  it("builds disabled navigation and upload controls without a usable location", () => {
    expect(
      buildWorkspaceToolbarModel({
        activeTab: { ...tab, bucket: undefined, historyBack: [], historyForward: [], prefix: "" },
        inspectorOpen: false,
        transferDrawerOpen: true,
      }),
    ).toMatchObject({
      backButton: { disabled: true },
      createButton: { disabled: true },
      filterText: "manifest",
      forwardButton: { disabled: true },
      inspectorButton: {
        ariaLabel: "Show inspector",
        pressed: false,
        tooltip: "Show inspector",
      },
      pathValue: "",
      transferButton: { pressed: true },
      upButton: { disabled: true },
      uploadButton: { disabled: true },
    });
  });

  it("builds empty toolbar values without an active tab", () => {
    expect(
      buildWorkspaceToolbarModel({
        inspectorOpen: false,
        transferDrawerOpen: false,
      }),
    ).toMatchObject({
      backButton: { disabled: true },
      createButton: { disabled: true },
      filterText: "",
      forwardButton: { disabled: true },
      pathValue: "",
      upButton: { disabled: true },
      uploadButton: { disabled: true },
    });
  });

  it("derives refresh progress from the active page-list request kind", () => {
    expect(
      buildWorkspaceToolbarModel({
        activeTab: tab,
        inspectorOpen: false,
        pageListRequest: { canceling: false, kind: "refresh", requestId: "prefix-1" },
        transferDrawerOpen: false,
      }).refreshButton,
    ).toEqual({
      ariaLabel: "Cancel refresh",
      busy: true,
      cancelable: true,
      disabled: false,
      tooltip: "Cancel refresh",
    });

    expect(
      buildWorkspaceToolbarModel({
        activeTab: tab,
        inspectorOpen: false,
        pageListRequest: { canceling: true, kind: "refresh", requestId: "prefix-1" },
        transferDrawerOpen: false,
      }).refreshButton,
    ).toMatchObject({
      ariaLabel: "Canceling refresh",
      busy: true,
      cancelable: false,
      disabled: true,
      tooltip: "Canceling refresh",
    });

    expect(
      buildWorkspaceToolbarModel({
        activeTab: tab,
        inspectorOpen: false,
        pageListRequest: {
          allowRefreshSupersession: true,
          canceling: false,
          kind: "refresh",
          requestId: "startup-1",
        },
        transferDrawerOpen: false,
      }).refreshButton,
    ).toMatchObject({
      ariaLabel: "Refresh objects",
      busy: true,
      cancelable: false,
      disabled: false,
    });

    expect(
      buildWorkspaceToolbarModel({
        activeTab: tab,
        inspectorOpen: false,
        pageListRequest: { canceling: false, kind: "prefetch", requestId: "prefetch-2" },
        transferDrawerOpen: false,
      }).refreshButton,
    ).toMatchObject({ busy: false, cancelable: false, disabled: false });
  });
});
