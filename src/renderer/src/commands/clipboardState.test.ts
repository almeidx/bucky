import { describe, expect, it } from "vitest";
import type { ConnectionId, ObjectRow, TabId } from "../../../shared/types.js";
import type { CopyContextSource } from "../state/dialogSources.js";
import type { ObjectPageState } from "../state/objectPageStore.js";
import {
  copyFailedObjectPage,
  copySelectionLabel,
  copySelectionText,
  staleCopyObjectPage,
} from "./clipboardState.js";

describe("clipboardState", () => {
  it("builds selection labels and text for keys and S3 URIs", () => {
    const rows = [objectRow("logs/a.txt"), objectRow("logs/b.txt")];
    const source: CopyContextSource = {
      bucket: "example-backups",
      connectionId: "connection-1" as ConnectionId,
      prefix: "logs/",
      tabId: "tab-1" as TabId,
    };

    expect(copySelectionLabel("key")).toBe("Copy selected keys");
    expect(copySelectionText("key", rows, source)).toBe("logs/a.txt\nlogs/b.txt");
    expect(copySelectionLabel("uri")).toBe("Copy selected S3 URIs");
    expect(copySelectionText("uri", rows, source)).toBe(
      "s3://example-backups/logs/a.txt\ns3://example-backups/logs/b.txt",
    );
  });

  it("falls back to keys when URI copy has no bucket source", () => {
    expect(copySelectionText("uri", [objectRow("a.txt")], undefined)).toBe("a.txt");
  });

  it("builds copy failure object-page statuses", () => {
    expect(staleCopyObjectPage(objectPage())).toEqual({
      ...objectPage(),
      status: "Copy context changed. Repeat the copy action to continue.",
    });
    expect(copyFailedObjectPage(objectPage(), "Copy selected keys", new Error("Denied"))).toEqual({
      ...objectPage(),
      status: "Copy selected keys failed: Denied",
    });
  });
});

function objectRow(key: string): ObjectRow {
  return {
    displayName: key.split("/").at(-1) ?? key,
    id: `object:${key}`,
    key,
    type: "object",
  };
}

function objectPage(): ObjectPageState {
  return {
    fullyLoaded: false,
    isTruncated: false,
    loading: false,
    rows: [],
    status: "Ready.",
  };
}
