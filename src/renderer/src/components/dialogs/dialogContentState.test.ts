import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import { downloadDialogModel } from "./dialogContentState.js";

describe("dialogContentState", () => {
  it("builds the single-object download model with a selection-relative preview", () => {
    expect(downloadDialogModel(downloadDialog({ keys: ["logs/app.log"], prefixes: [] }))).toEqual({
      conflictPolicyOptions: [
        { value: "rename", label: "Keep both" },
        { value: "overwrite", label: "Overwrite" },
        { value: "skip", label: "Skip" },
      ],
      destinationDescription: "Saves as /tmp/downloads/app.log",
      destinationPlaceholder: "Choose a download folder",
      pathLayoutOption: {
        description: "Recreates logs/ inside the destination.",
        label: "Keep the full path from the bucket root",
      },
      showRememberDefault: true,
      showSaveAsFileButton: true,
      startButton: {
        ariaLabel: "Start download",
        label: "Start",
      },
      summary: "1 file",
    });
  });

  it("previews the bucket layout when the dialog keeps full paths", () => {
    expect(
      downloadDialogModel(downloadDialog({ keys: ["logs/app.log"], pathLayout: "bucket" })),
    ).toMatchObject({
      destinationDescription: "Saves as /tmp/downloads/logs/app.log",
    });
    expect(
      downloadDialogModel(
        downloadDialog({ keys: [], prefixes: ["logs/archive/"], pathLayout: "bucket" }),
      ),
    ).toMatchObject({
      destinationDescription: "Saves into /tmp/downloads/logs/archive/",
      pathLayoutOption: {
        description: "Recreates logs/ inside the destination.",
        label: "Keep the full path from the bucket root",
      },
      summary: "1 folder",
    });
    expect(
      downloadDialogModel(
        downloadDialog({
          keys: ["logs/app.log"],
          prefixes: ["logs/archive/"],
          pathLayout: "bucket",
        }),
      ),
    ).toMatchObject({
      destinationDescription: "Recreates each item's full bucket path inside this folder.",
    });
  });

  it("describes folder and batch selections without a per-item preview", () => {
    expect(
      downloadDialogModel(downloadDialog({ keys: [], prefixes: ["logs/archive/"] })),
    ).toMatchObject({
      destinationDescription: "Saves into /tmp/downloads/archive/",
      showSaveAsFileButton: false,
      summary: "1 folder",
    });
    expect(
      downloadDialogModel(
        downloadDialog({
          keys: ["logs/app.log", "logs/error.log"],
          prefixes: ["logs/archive/"],
        }),
      ),
    ).toMatchObject({
      destinationDescription: "Files are saved into this folder; folders keep their contents.",
      showSaveAsFileButton: false,
      summary: "2 files and 1 folder",
    });
  });

  it("hides the path layout option when nothing would be stripped or an exact file is chosen", () => {
    expect(downloadDialogModel(downloadDialog({ keys: ["manifest.json"] }))).toMatchObject({
      destinationDescription: "Saves as /tmp/downloads/manifest.json",
      pathLayoutOption: undefined,
    });
    expect(downloadDialogModel(downloadDialog({ destination: "  " }))).toMatchObject({
      destinationDescription: undefined,
    });
    expect(
      downloadDialogModel(
        downloadDialog({ destination: "/tmp/custom.log", destinationKind: "file" }),
      ),
    ).toMatchObject({
      destinationDescription: "This object will be saved to the exact file path shown.",
      destinationPlaceholder: "Choose an exact file path",
      pathLayoutOption: undefined,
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
    pathLayout: "selection",
    conflictPolicy: "rename",
    rememberDefault: false,
    alwaysAsk: false,
    ...overrides,
  };
}
