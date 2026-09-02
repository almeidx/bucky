import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DownloadDialogState } from "../../state/dialogState.js";
import {
  downloadConfirmationDestinationIntent,
  downloadConfirmationDestinationSelectionFailedStatus,
  downloadConfirmationPreferencesUpdate,
  downloadConfirmationStartFailedStatus,
  downloadConfirmationStartRequest,
} from "./downloadConfirmationState.js";

const source: DialogSource = {
  bucket: "example-backups",
  connectionId: "connection-1" as ConnectionId,
  prefix: "",
  tabId: "tab-1" as TabId,
};

describe("downloadConfirmationState", () => {
  it("uses a trimmed dialog destination without opening a picker", () => {
    expect(
      downloadConfirmationDestinationIntent(downloadDialog({ destination: " /tmp/logs " })),
    ).toEqual({
      destination: "/tmp/logs",
      kind: "selected",
    });
  });

  it("plans directory and file destination picker defaults", () => {
    expect(downloadConfirmationDestinationIntent(downloadDialog(), "/tmp/defaults")).toEqual({
      defaultDirectory: "/tmp/defaults",
      kind: "choose-directory",
    });
    expect(
      downloadConfirmationDestinationIntent(
        downloadDialog({
          destinationKind: "file",
          keys: ["logs/app.log"],
        }),
        "/tmp/defaults/",
      ),
    ).toEqual({
      defaultPath: "/tmp/defaults/app.log",
      kind: "choose-file",
    });
    expect(
      downloadConfirmationDestinationIntent(
        downloadDialog({
          destinationKind: "file",
          keys: [],
        }),
      ),
    ).toEqual({
      defaultPath: "download",
      kind: "choose-file",
    });
  });

  it("plans download preference persistence only when needed", () => {
    expect(
      downloadConfirmationPreferencesUpdate({
        destination: "/tmp/new-default",
        dialog: downloadDialog({ rememberDefault: true }),
      }),
    ).toEqual({
      alwaysAskDownloadDirectory: false,
      defaultDownloadDirectory: "/tmp/new-default",
    });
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

  it("builds start-download requests from the dialog and chosen destination", () => {
    expect(
      downloadConfirmationStartRequest(
        downloadDialog({
          conflictPolicy: "overwrite",
          destinationKind: "file",
          keys: ["manifest.json"],
          prefixes: ["configs/"],
        }),
        "/tmp/manifest.json",
      ),
    ).toEqual({
      bucket: "example-backups",
      connectionId: "connection-1",
      conflictPolicy: "overwrite",
      destination: "/tmp/manifest.json",
      destinationKind: "file",
      keys: ["manifest.json"],
      pathLayout: "selection",
      prefixes: ["configs/"],
    });
  });

  it("builds user-facing confirmation failure statuses", () => {
    expect(
      downloadConfirmationDestinationSelectionFailedStatus(new Error("Portal picker unavailable.")),
    ).toBe("Download destination selection failed: Portal picker unavailable.");
    expect(downloadConfirmationStartFailedStatus(new Error("Download queue unavailable."))).toBe(
      "Download start failed: Download queue unavailable.",
    );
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
    pathLayout: "selection",
    prefixes: [],
    rememberDefault: false,
    source,
    ...overrides,
  };
}
