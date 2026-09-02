import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
  STALE_DOWNLOAD_SELECTION_STATUS,
  closeDownloadDialogForSource,
  closeMatchingDownloadDialog,
  staleDownloadSelectionObjectPage,
} from "./downloadStaleGuards.js";

const source: DialogSource = {
  tabId: "tab-1" as TabId,
  connectionId: "connection-1" as ConnectionId,
  bucket: "example-backups",
  prefix: "",
};

describe("downloadStaleGuardState", () => {
  it("closes only matching download dialogs", () => {
    const dialog = downloadDialog();

    expect(closeMatchingDownloadDialog(dialog, dialog)).toEqual({ kind: "none" });
    expect(closeMatchingDownloadDialog({ ...dialog, alwaysAsk: true }, dialog)).toEqual({
      ...dialog,
      alwaysAsk: true,
    });
  });

  it("closes download dialogs by source without touching unrelated dialogs", () => {
    const dialog = downloadDialog();

    expect(closeDownloadDialogForSource(dialog, source)).toEqual({ kind: "none" });
    expect(
      closeDownloadDialogForSource(
        downloadDialog({ source: { ...source, bucket: "logs" } }),
        source,
      ),
    ).toMatchObject({ kind: "download", source: { bucket: "logs" } });
    expect(closeDownloadDialogForSource({ kind: "none" }, source)).toEqual({ kind: "none" });
  });

  it("builds stale download object-page status", () => {
    expect(staleDownloadSelectionObjectPage(objectPage())).toEqual({
      ...objectPage(),
      status: STALE_DOWNLOAD_SELECTION_STATUS,
    });
  });
});

function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
  return {
    kind: "download",
    source,
    keys: ["manifest.json"],
    prefixes: [],
    destination: "",
    destinationKind: "directory",
    pathLayout: "selection",
    conflictPolicy: "rename",
    rememberDefault: true,
    alwaysAsk: false,
    ...overrides,
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: false,
  };
}
