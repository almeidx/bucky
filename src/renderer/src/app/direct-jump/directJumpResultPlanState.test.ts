import { describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ListPrefixResult,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import {
  directJumpResultPlan,
  directJumpTabState,
  directJumpTargetSource,
  selectedDirectJumpRow,
} from "./directJumpState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "",
};
const tab: BrowseTabState = {
  bucket: "example-backups",
  connectionId,
  filterText: "json",
  historyBack: [{ connectionId, bucket: "example-backups", prefix: "archive/" }],
  historyForward: [{ connectionId, bucket: "example-backups", prefix: "tmp/" }],
  id: tabId,
  loaded: true,
  prefix: "",
  selectedKeys: ["old.json"],
  selectedRowIds: ["object:old.json"],
  sort: { column: "size", direction: "desc", complete: true },
};
const objectRow: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};
const prefixRow: ObjectRow = {
  displayName: "manifest.json",
  id: "prefix:manifest.json",
  key: "manifest.json",
  type: "prefix",
};

describe("direct jump result plan state", () => {
  it("selects only concrete object rows from direct-jump results", () => {
    expect(
      selectedDirectJumpRow({
        selectedKey: "manifest.json",
        rows: listResult([prefixRow, objectRow]),
      }),
    ).toBe(objectRow);
    expect(
      selectedDirectJumpRow({
        selectedKey: "missing.json",
        rows: listResult([objectRow]),
      }),
    ).toBeUndefined();
  });

  it("builds target sources and tab state for resolved direct jumps", () => {
    const result = { bucket: "example-backups", prefix: "configs/", selectedKey: "manifest.json" };
    const nextTab = directJumpTabState(tab, result, objectRow);

    expect(
      directJumpTargetSource(source, { bucket: "example-backups", prefix: "configs/" }),
    ).toEqual({
      tabId,
      connectionId,
      bucket: "example-backups",
      prefix: "configs/",
    });
    expect(nextTab).toEqual({
      ...tab,
      prefix: "configs/",
      sort: undefined,
      selectedKeys: ["manifest.json"],
      selectedRowIds: ["object:manifest.json"],
      loaded: true,
      historyBack: [
        { connectionId, bucket: "example-backups", prefix: "archive/" },
        { connectionId, bucket: "example-backups", prefix: "" },
      ],
      historyForward: [],
    });
    expect(
      directJumpResultPlan(tab, source, {
        ...result,
        treatedAs: "object",
        rows: listResult([objectRow]),
      }),
    ).toEqual({
      nextTab,
      selectedRow: objectRow,
      targetSource: {
        tabId,
        connectionId,
        bucket: "example-backups",
        prefix: "configs/",
      },
    });
  });

  it("clears prefix history when direct jumps switch buckets", () => {
    expect(
      directJumpTabState(tab, { bucket: "logs", prefix: "", selectedKey: undefined }, undefined),
    ).toEqual({
      ...tab,
      bucket: "logs",
      prefix: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: true,
      historyBack: [],
      historyForward: [],
    });
  });
});

function listResult(rows: ObjectRow[]): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "configs/",
    rows,
    isTruncated: false,
    loadedCount: rows.length,
    statusMessage: "End of prefix.",
  };
}
