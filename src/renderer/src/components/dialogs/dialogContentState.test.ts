import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import { downloadDialogModel } from "./dialogContentState.js";

describe("dialogContentState", () => {
  it("builds download dialog counts and single-object affordance state", () => {
    expect(
      downloadDialogModel(
        downloadDialog({
          keys: ["logs/app.log"],
          prefixes: [],
        }),
      ),
    ).toEqual({
      conflictPolicyOptions: [
        { value: "rename", label: "Rename conflicting files" },
        { value: "overwrite", label: "Overwrite conflicting files" },
        { value: "skip", label: "Skip conflicting files" },
        { value: "cancel", label: "Cancel conflicting files" },
      ],
      destinationPlaceholder: "Choose a download directory",
      exactFilePathMessage: undefined,
      hasSingleObjectSelection: true,
      prefixDiscoveryMessage: undefined,
      prefixCount: 0,
      showRememberDefault: true,
      showSaveAsFileButton: true,
      startButton: {
        ariaLabel: "Start download",
        label: "Start",
      },
      summary:
        "1 selected item(s). Prefix downloads preserve the directory tree under the destination.",
      selectedItemCount: 1,
    });
    expect(
      downloadDialogModel(
        downloadDialog({
          keys: ["logs/app.log", "logs/error.log"],
          prefixes: ["logs/archive/"],
        }),
      ),
    ).toMatchObject({
      hasSingleObjectSelection: false,
      prefixDiscoveryMessage:
        "Prefix objects are discovered as the download runs; the total is still being discovered until enumeration finishes.",
      prefixCount: 1,
      showSaveAsFileButton: false,
      selectedItemCount: 3,
    });
    expect(
      downloadDialogModel(
        downloadDialog({
          keys: [],
          prefixes: ["logs/archive/"],
        }),
      ),
    ).toMatchObject({
      hasSingleObjectSelection: false,
      prefixCount: 1,
      selectedItemCount: 1,
    });
  });

  it("builds download dialog file-destination affordance state", () => {
    expect(
      downloadDialogModel(
        downloadDialog({
          destinationKind: "file",
        }),
      ),
    ).toMatchObject({
      destinationPlaceholder: "Choose an exact file path",
      exactFilePathMessage: "This object will be saved to the exact file path shown.",
      showRememberDefault: false,
    });
  });
});

function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
  return {
    kind: "download",
    keys: ["logs/app.log"],
    prefixes: [],
    source: {
      bucket: "example-backups",
      connectionId: "connection-1" as ConnectionId,
      prefix: "logs/",
      tabId: "tab-1" as BrowseTabState["id"],
    },
    destination: "/tmp/downloads",
    destinationKind: "directory",
    conflictPolicy: "rename",
    rememberDefault: false,
    alwaysAsk: false,
    ...overrides,
  };
}
