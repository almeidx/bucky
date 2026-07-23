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
}: {
  level: "plain" | "typed";
  typed?: string;
}): Extract<DialogState, { kind: "confirm-delete" }> {
  return {
    kind: "confirm-delete",
    keys: [],
    plan: {
      examples: ["logs/"],
      level,
      message: "Delete logs?",
      typedValue: level === "typed" ? "logs/" : undefined,
    },
    prefixes: ["logs/"],
    source: {
      bucket: "example-backups",
      connectionId,
      prefix: "",
      tabId,
    },
    typed,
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
