import { describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ListPrefixResult,
  NormalizedError,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
  STALE_DIRECT_JUMP_STATUS,
  directJumpFailurePlan,
  directJumpObjectPageForRows,
  directJumpResultPlan,
  directJumpTabState,
  directJumpTargetSource,
  failedDirectJumpObjectPage,
  failedDirectJumpTabUpdateObjectPage,
  resolvedDirectJumpObjectPage,
  resolvingDirectJumpObjectPage,
  selectedDirectJumpRow,
  staleDirectJumpObjectPage,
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

function listResult(rows: ObjectRow[], state: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "configs/",
    rows,
    isTruncated: false,
    loadedCount: rows.length,
    statusMessage: "End of prefix.",
    ...state,
  };
}

describe("direct jump state", () => {
  describe("object page state", () => {
    it("builds object-page state for row results", () => {
      const rows = listResult([objectRow], {
        continuationToken: "page-2",
        isTruncated: true,
        statusMessage: "Loaded first page.",
      });

      expect(directJumpObjectPageForRows(rows, false)).toEqual({
        continuationToken: "page-2",
        continuationMessage: "Loaded first page.",
        continuationStatus: undefined,
        fullyLoaded: false,
        isTruncated: true,
        loading: false,
        rows: [objectRow],
        status: "Loaded first page.",
      });
      expect(directJumpObjectPageForRows(rows, true)).toMatchObject({
        continuationMessage: "Loaded 1 rows; row soft ceiling reached.",
        continuationStatus: "row-ceiling",
        status: "Loaded 1 rows; row soft ceiling reached.",
      });
    });

    it("builds resolving, resolved, and stale object-page status updates", () => {
      const readyPage = {
        fullyLoaded: true,
        isTruncated: false,
        loading: false,
        rows: [objectRow],
        status: "Ready.",
      } satisfies ObjectPageState;
      const resolvingPage = resolvingDirectJumpObjectPage(readyPage, "field", "configs/");

      expect(resolvingPage).toEqual({
        ...readyPage,
        continuationMessage: undefined,
        continuationStatus: undefined,
        directJumpFeedback: "field",
        directJumpFieldError: undefined,
        directJumpPreviousStatus: "Ready.",
        directJumpSubmittedValue: "configs/",
        loading: true,
        status: "Resolving path.",
      });
      expect(resolvedDirectJumpObjectPage(resolvingPage)).toEqual({
        ...readyPage,
        continuationMessage: undefined,
        continuationStatus: undefined,
      });
      expect(staleDirectJumpObjectPage(resolvingPage)).toEqual({
        ...readyPage,
        continuationMessage: undefined,
        continuationStatus: undefined,
        loading: false,
        status: STALE_DIRECT_JUMP_STATUS,
      });
    });

    it("builds failed object-page status updates", () => {
      const resolvingPage = resolvingDirectJumpObjectPage({
        fullyLoaded: true,
        isTruncated: false,
        loading: true,
        rows: [objectRow],
        status: "Ready.",
      });
      expect(failedDirectJumpObjectPage("Path jump failed.", false)(resolvingPage)).toMatchObject({
        loading: false,
        status: "Path jump failed.",
      });
      const fieldResolvingPage = resolvingDirectJumpObjectPage(
        resolvingPage,
        "field",
        "restricted/",
      );
      expect(
        failedDirectJumpObjectPage("Path jump failed.", true)(fieldResolvingPage),
      ).toMatchObject({
        directJumpFeedback: "field",
        directJumpFieldError: "Path jump failed.",
        directJumpSubmittedValue: "restricted/",
        loading: false,
        status: "Ready.",
      });
      expect(
        failedDirectJumpTabUpdateObjectPage(
          new Error("State store unavailable."),
          false,
        )(resolvingPage).status,
      ).toBe("Path update failed: State store unavailable.");
    });
  });

  describe("result plan state", () => {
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
      const result = {
        bucket: "example-backups",
        prefix: "configs/",
        selectedKey: "manifest.json",
      };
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

  describe("failure state", () => {
    it("builds direct-jump failure plans", () => {
      const normalizedError: NormalizedError = {
        category: "access-denied",
        title: "Permission denied",
        message: "The provider denied direct jump.",
        hint: "Check access.",
      };

      expect(
        directJumpFailurePlan("example-backups", "s3://logs/restricted", normalizedError),
      ).toEqual({
        failedBucket: "logs",
        normalizedError,
        regionAdoptionBucket: "logs",
        status: "The provider denied direct jump.",
      });
      expect(
        directJumpFailurePlan(
          "example-backups",
          "logs/restricted",
          new Error("Provider unavailable."),
        ),
      ).toEqual({
        failedBucket: "example-backups",
        normalizedError: undefined,
        regionAdoptionBucket: "example-backups",
        status: "Provider unavailable.",
      });
      expect(
        directJumpFailurePlan("example-backups", "s3:///restricted", "transport closed"),
      ).toEqual({
        failedBucket: "example-backups",
        normalizedError: undefined,
        regionAdoptionBucket: "",
        status: "Path jump failed.",
      });
    });
  });
});
