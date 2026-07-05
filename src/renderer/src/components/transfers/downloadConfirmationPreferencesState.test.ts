import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DownloadDialogState } from "../../state/dialogState.js";
import { downloadConfirmationPreferencesUpdate } from "./downloadConfirmationPreferencesState.js";

const source: DialogSource = {
  bucket: "example-backups",
  connectionId: "connection-1" as ConnectionId,
  prefix: "",
  tabId: "tab-1" as TabId,
};

describe("downloadConfirmationPreferencesState", () => {
  it("stores directory destinations when requested", () => {
    expect(
      downloadConfirmationPreferencesUpdate({
        destination: "/tmp/new-default",
        dialog: downloadDialog({ rememberDefault: true }),
      }),
    ).toEqual({
      alwaysAskDownloadDirectory: false,
      defaultDownloadDirectory: "/tmp/new-default",
    });
  });

  it("preserves existing defaults when only always-ask changed", () => {
    expect(
      downloadConfirmationPreferencesUpdate({
        alwaysAskDownloadDirectory: false,
        defaultDownloadDirectory: "/tmp/current-default",
        destination: "/tmp/one-off",
        dialog: downloadDialog({ alwaysAsk: true, rememberDefault: false }),
      }),
    ).toEqual({
      alwaysAskDownloadDirectory: true,
      defaultDownloadDirectory: "/tmp/current-default",
    });
  });

  it("does not persist exact file destinations or unchanged one-off choices", () => {
    expect(
      downloadConfirmationPreferencesUpdate({
        alwaysAskDownloadDirectory: false,
        defaultDownloadDirectory: "/tmp/current-default",
        destination: "/tmp/exact-file",
        dialog: downloadDialog({
          destinationKind: "file",
          rememberDefault: true,
        }),
      }),
    ).toBeUndefined();
    expect(
      downloadConfirmationPreferencesUpdate({
        alwaysAskDownloadDirectory: false,
        destination: "/tmp/one-off",
        dialog: downloadDialog({ rememberDefault: false }),
      }),
    ).toBeUndefined();
  });
});

function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
  return {
    alwaysAsk: false,
    conflictPolicy: "rename",
    destination: "",
    destinationKind: "directory",
    keys: ["manifest.json"],
    kind: "download",
    prefixes: [],
    rememberDefault: false,
    source,
    ...overrides,
  };
}
