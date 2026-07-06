import { describe, expect, it } from "vitest";
import type { ConnectionId, ObjectRow, TabId } from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import { buildObjectRenameDialogState } from "./objectRenameDialogState.js";

const source: DialogSource = {
  bucket: "source-bucket",
  connectionId: "connection-1" as ConnectionId,
  prefix: "docs/",
  tabId: "tab-1" as TabId,
};

describe("objectRenameDialogState", () => {
  it("returns no dialog without a source or rows", () => {
    expect(
      buildObjectRenameDialogState({ rows: [objectRow()], source: undefined }),
    ).toBeUndefined();
    expect(buildObjectRenameDialogState({ rows: [], source })).toBeUndefined();
  });

  it("builds a single-object rename dialog only for move single-object mode", () => {
    expect(
      buildObjectRenameDialogState({
        mode: "single-object",
        rows: [objectRow({ key: "docs/report.txt" })],
        source,
      }),
    ).toMatchObject({
      kind: "rename",
      destinationBucket: "source-bucket",
      destinationPrefix: "docs/",
      operation: "move",
      remoteConflictPolicy: "cancel",
      singleObjectName: "report.txt",
      typed: "",
      typedTarget: undefined,
      typedValue: undefined,
    });
    expect(
      buildObjectRenameDialogState({
        mode: "single-object",
        operation: "copy",
        rows: [objectRow()],
        source,
      })?.singleObjectName,
    ).toBeUndefined();
  });

  it("uses prefix typed confirmation for one selected prefix", () => {
    expect(
      buildObjectRenameDialogState({
        rows: [prefixRow("docs/photos/")],
        source,
      }),
    ).toMatchObject({
      typedTarget: "prefix",
      typedValue: "docs/photos/",
    });
  });

  it("uses bucket typed confirmation for multiple selected prefixes", () => {
    expect(
      buildObjectRenameDialogState({
        rows: [prefixRow("docs/photos/"), prefixRow("docs/videos/")],
        source,
      }),
    ).toMatchObject({
      typedTarget: "bucket",
      typedValue: "source-bucket",
    });
  });

  it("passes selected rows through unchanged", () => {
    const rows = [objectRow({ id: "object:docs/a.txt" }), prefixRow("docs/photos/")];
    expect(buildObjectRenameDialogState({ operation: "copy", rows, source })?.rows).toBe(rows);
  });
});

function objectRow(patch: Partial<ObjectRow> = {}): ObjectRow {
  return {
    displayName: "report.txt",
    id: "object:docs/report.txt",
    key: "docs/report.txt",
    type: "object",
    ...patch,
  };
}

function prefixRow(key: string): ObjectRow {
  return {
    displayName: key,
    id: `prefix:${key}`,
    key,
    type: "prefix",
  };
}
