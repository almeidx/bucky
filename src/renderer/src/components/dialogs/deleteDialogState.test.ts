import { describe, expect, it } from "vitest";
import type { BucketSummary, ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import { isConfirmDeleteDisabled, isDeleteBucketDisabled } from "./deleteDialogState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const bucket: BucketSummary = {
  manuallyPinned: false,
  name: "example-backups",
  status: "verified",
};

describe("deleteDialogState", () => {
  it("enables plain delete confirmations and gates typed delete confirmations", () => {
    expect(isConfirmDeleteDisabled(confirmDeleteDialog({ level: "plain" }))).toBe(false);
    expect(
      isConfirmDeleteDisabled(
        confirmDeleteDialog({ level: "plain", versioningStatus: "checking" }),
      ),
    ).toBe(true);
    expect(isConfirmDeleteDisabled(confirmDeleteDialog({ level: "typed", typed: "wrong/" }))).toBe(
      true,
    );
    expect(isConfirmDeleteDisabled(confirmDeleteDialog({ level: "typed", typed: "logs/" }))).toBe(
      false,
    );
  });

  it("requires the bucket name before enabling bucket deletion", () => {
    expect(isDeleteBucketDisabled(confirmDeleteBucketDialog(""))).toBe(true);
    expect(isDeleteBucketDisabled(confirmDeleteBucketDialog("example-backups"))).toBe(false);
  });
});

function confirmDeleteDialog({
  level,
  typed = "",
  versioningStatus = "unversioned",
}: {
  level: "plain" | "typed";
  typed?: string;
  versioningStatus?: "checking" | "unversioned";
}): Extract<DialogState, { kind: "confirm-delete" }> {
  return {
    kind: "confirm-delete",
    attemptId: 1,
    keys: [],
    plan: {
      level,
      message: "Delete logs?",
      objectCount: 0,
      prefixCount: 1,
      preview: [{ key: "logs/", type: "Prefix" }],
      remainingCount: 0,
      typedValue: level === "typed" ? "logs/" : undefined,
      versioningStatus,
    },
    prefixes: ["logs/"],
    rows: [{ id: "prefix:logs/", key: "logs/", type: "prefix", displayName: "logs" }],
    source: {
      bucket: "example-backups",
      connectionId,
      prefix: "",
      tabId,
    },
    typed,
    versioningStatus,
  };
}

function confirmDeleteBucketDialog(
  typed: string,
): Extract<DialogState, { kind: "confirm-delete-bucket" }> {
  return {
    bucket,
    kind: "confirm-delete-bucket",
    source: {
      connectionId,
      tabId,
    },
    typed,
  };
}
