import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
  bucketRootTabForSelection,
  bucketSelectionFailedObjectPage,
  connectionShellTabForSelection,
  connectionSwitchFailedObjectPage,
  emptyConnectionSelectionObjectPage,
  newBucketRootTab,
  staleBucketSelectionObjectPage,
  staleConnectionSelectionObjectPage,
} from "./sidebarNavigationTabState.js";

const connectionId = "connection-1" as ConnectionId;
const archiveConnectionId = "connection-archive" as ConnectionId;

describe("sidebarNavigationTabState", () => {
  it("builds connection and bucket selection tabs with browser state reset", () => {
    const currentTab = {
      ...connectionShellTabForSelection(undefined, connectionId),
      bucket: "example-backups",
      prefix: "logs/",
      filterText: "manifest",
      sort: { column: "name", direction: "desc", complete: true } as const,
      selectedKeys: ["logs/manifest.json"],
      selectedRowIds: ["object:logs/manifest.json"],
      loaded: true,
      historyBack: [{ bucket: "example-backups", prefix: "" }],
      historyForward: [{ bucket: "example-backups", prefix: "archive/" }],
    };

    expect(connectionShellTabForSelection(currentTab, archiveConnectionId)).toMatchObject({
      connectionId: archiveConnectionId,
      bucket: undefined,
      prefix: "",
      filterText: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    });
    expect(bucketRootTabForSelection(currentTab, "reports")).toMatchObject({
      bucket: "reports",
      prefix: "",
      filterText: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    });
    expect(newBucketRootTab(connectionId, "logs")).toMatchObject({
      connectionId,
      bucket: "logs",
      prefix: "",
    });
  });

  it("builds sidebar navigation object-page status states", () => {
    expect(emptyConnectionSelectionObjectPage()).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Choose a bucket.",
      fullyLoaded: false,
    });
    expect(staleBucketSelectionObjectPage(objectPage())).toEqual({
      ...objectPage(),
      loading: false,
      status: "Bucket selection changed. Select the bucket again to open it.",
    });
    expect(staleConnectionSelectionObjectPage(objectPage())).toEqual({
      ...objectPage(),
      loading: false,
      status: "Connection selection changed. Select the connection again to open it.",
    });
    expect(
      bucketSelectionFailedObjectPage(objectPage(), new Error("State store unavailable.")).status,
    ).toBe("Bucket selection failed: State store unavailable. Select the bucket again to retry.");
    expect(connectionSwitchFailedObjectPage(objectPage(), "closed").status).toBe(
      "Connection switch failed: closed",
    );
  });
});

function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:logs/manifest.json",
        type: "object",
        key: "logs/manifest.json",
        displayName: "manifest.json",
      },
    ],
    isTruncated: false,
    loading: true,
    status: "Loading...",
    fullyLoaded: false,
  };
}
