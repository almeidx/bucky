import { describe, expect, it } from "vitest";
import type { BucketSummary, ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import {
  isConfirmDeleteDisabled,
  isDeleteBucketDisabled,
  isDialogSubmitEvent,
} from "./deleteDialogState.js";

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

  it("treats only unmodified Enter as a dialog submit key", () => {
    expect(isDialogSubmitEvent(keyEvent({ key: "Enter" }))).toBe(true);
    expect(isDialogSubmitEvent(keyEvent({ key: "Escape" }))).toBe(false);
    expect(isDialogSubmitEvent(keyEvent({ key: "Enter", altKey: true }))).toBe(false);
    expect(isDialogSubmitEvent(keyEvent({ key: "Enter", ctrlKey: true }))).toBe(false);
    expect(isDialogSubmitEvent(keyEvent({ key: "Enter", metaKey: true }))).toBe(false);
    expect(isDialogSubmitEvent(keyEvent({ key: "Enter", shiftKey: true }))).toBe(false);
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

function keyEvent(
  patch: Partial<Parameters<typeof isDialogSubmitEvent>[0]>,
): Parameters<typeof isDialogSubmitEvent>[0] {
  return {
    altKey: false,
    ctrlKey: false,
    key: "",
    metaKey: false,
    shiftKey: false,
    ...patch,
  };
}
