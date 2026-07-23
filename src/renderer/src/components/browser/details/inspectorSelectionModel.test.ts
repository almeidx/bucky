import { describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  HeadObjectDetails,
  ObjectRow,
} from "../../../../../shared/types.js";
import {
  buildInspectorSelectionModel,
  matchingInspectorDetails,
} from "./inspectorSelectionModel.js";

const connectionId = "connection-1" as ConnectionId;
const bucket = "example-backups";
const row: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};
const details: HeadObjectDetails = {
  bucket,
  escapedKey: row.key,
  key: row.key,
  metadata: {},
  s3Uri: `s3://${bucket}/${row.key}`,
};

describe("inspectorSelectionModel", () => {
  it("only exposes details that match the selected bucket and key", () => {
    expect(
      buildInspectorSelectionModel({
        bucket,
        connectionId,
        details,
        selectedRows: [row],
      }),
    ).toEqual({ details, kind: "details" });

    expect(
      buildInspectorSelectionModel({
        bucket,
        connectionId,
        details,
        selectedRows: [{ ...row, id: "object:README.md", key: "README.md" }],
      }),
    ).toEqual({ kind: "selection" });
  });

  it("keeps matching details unavailable until their active refresh resolves", () => {
    const request = {
      bucket,
      connectionId,
      key: row.key,
      requestId: 4,
      status: "loading" as const,
    };

    expect(
      buildInspectorSelectionModel({
        bucket,
        connectionId,
        details,
        request,
        selectedRows: [row],
      }),
    ).toEqual({ key: row.key, kind: "loading" });
    expect(
      matchingInspectorDetails({ bucket, connectionId }, [row], details, request),
    ).toBeUndefined();
  });

  it("only exposes failures for the current connection, bucket, and key", () => {
    expect(
      buildInspectorSelectionModel({
        bucket,
        connectionId,
        request: {
          bucket,
          connectionId,
          key: row.key,
          message: "Access denied.",
          requestId: 4,
          status: "error",
        },
        selectedRows: [row],
      }),
    ).toEqual({
      key: row.key,
      kind: "error",
      message: "Access denied.",
    });

    expect(
      buildInspectorSelectionModel({
        bucket,
        connectionId,
        request: {
          bucket,
          connectionId: "connection-2" as ConnectionId,
          key: row.key,
          message: "Stale failure.",
          requestId: 3,
          status: "error",
        },
        selectedRows: [row],
      }),
    ).toEqual({ kind: "selection" });
  });

  it("withholds action details when the current selection no longer matches", () => {
    const activeTab = { bucket } as BrowseTabState;

    expect(matchingInspectorDetails(activeTab, [row], details)).toBe(details);
    expect(
      matchingInspectorDetails(
        activeTab,
        [{ ...row, id: "object:README.md", key: "README.md" }],
        details,
      ),
    ).toBeUndefined();
    expect(matchingInspectorDetails(activeTab, [], details)).toBeUndefined();
  });
});
