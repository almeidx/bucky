import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { DownloadDialogState } from "../../state/dialogState.js";
import {
  downloadDestinationSelectionFailedStatus,
  downloadDirectoryPickerDefault,
  downloadFilePickerDefault,
  selectedDownloadDirectoryDialog,
  selectedDownloadFileDialog,
} from "./downloadDestinationState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "",
};

describe("downloadDestinationState", () => {
  it("builds directory picker defaults from dialog destination or stored defaults", () => {
    expect(downloadDirectoryPickerDefault(downloadDialog({ destination: "/tmp/current" }))).toBe(
      "/tmp/current",
    );
    expect(downloadDirectoryPickerDefault(downloadDialog(), "/tmp/default")).toBe("/tmp/default");
    expect(downloadDirectoryPickerDefault(downloadDialog())).toBeUndefined();
  });

  it("builds file picker defaults from directory and file destinations", () => {
    expect(downloadFilePickerDefault(downloadDialog({ destination: "/tmp/default" }))).toBe(
      "/tmp/default/manifest.json",
    );
    expect(downloadFilePickerDefault(downloadDialog(), "/tmp/default/")).toBe(
      "/tmp/default/manifest.json",
    );
    expect(
      downloadFilePickerDefault(
        downloadDialog({
          destination: "/tmp/custom-name.json",
          destinationKind: "file",
        }),
      ),
    ).toBe("/tmp/custom-name.json");
  });

  it("updates matching download dialogs with selected directory and file destinations", () => {
    const expected = downloadDialog();
    expect(selectedDownloadDirectoryDialog(expected, expected, "/tmp/downloads")).toEqual({
      ...downloadDialog(),
      destination: "/tmp/downloads",
      destinationKind: "directory",
    });
    expect(selectedDownloadFileDialog(expected, expected, "/tmp/manifest.json")).toEqual({
      ...downloadDialog(),
      destination: "/tmp/manifest.json",
      destinationKind: "file",
      rememberDefault: false,
    });
  });

  it("leaves non-download and stale-source dialogs unchanged", () => {
    const noneDialog: DialogState = { kind: "none" };
    const staleDialog = downloadDialog({
      source: { ...source, prefix: "archive/" },
    });

    const expected = downloadDialog();
    expect(selectedDownloadDirectoryDialog(noneDialog, expected, "/tmp/downloads")).toBe(
      noneDialog,
    );
    expect(selectedDownloadDirectoryDialog(staleDialog, expected, "/tmp/downloads")).toBe(
      staleDialog,
    );
    expect(selectedDownloadFileDialog(staleDialog, expected, "/tmp/manifest.json")).toBe(
      staleDialog,
    );
  });

  it("builds destination selection failure status", () => {
    expect(downloadDestinationSelectionFailedStatus(new Error("Portal picker unavailable."))).toBe(
      "Download destination selection failed: Portal picker unavailable.",
    );
  });
});

function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
  return {
    kind: "download",
    keys: ["manifest.json"],
    prefixes: [],
    source,
    destination: "",
    destinationKind: "directory",
    pathLayout: "selection",
    conflictPolicy: "rename",
    rememberDefault: true,
    alwaysAsk: false,
    ...overrides,
  };
}
