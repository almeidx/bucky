import { describe, expect, it, vi } from "vitest";
import { downloadDialog } from "../../state/dialogSourceDialogTestFixtures.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import {
  downloadDialogWithField,
  isSameDownloadDialogScope,
  updateDownloadDialogField,
} from "./downloadDialogAdapterState.js";

describe("downloadDialogAdapterState", () => {
  it("updates fields only on matching download dialog scopes", () => {
    const dialog = downloadDialog();

    expect(downloadDialogWithField(dialog, dialog, "destination", "/tmp/other")).toEqual({
      ...dialog,
      destination: "/tmp/other",
    });
    expect(
      downloadDialogWithField(
        downloadDialog({ keys: ["logs/other.json"] }),
        dialog,
        "destination",
        "/tmp/other",
      ),
    ).toEqual(downloadDialog({ keys: ["logs/other.json"] }));
    expect(downloadDialogWithField({ kind: "none" }, dialog, "alwaysAsk", true)).toEqual({
      kind: "none",
    });
  });

  it("matches source, selected rows, prefixes, and destination mode", () => {
    const dialog = downloadDialog();

    expect(isSameDownloadDialogScope(dialog, dialog)).toBe(true);
    expect(isSameDownloadDialogScope(downloadDialog({ prefixes: ["logs/"] }), dialog)).toBe(false);
    expect(isSameDownloadDialogScope(downloadDialog({ destinationKind: "file" }), dialog)).toBe(
      false,
    );
  });

  it("wraps matching field updates for dialog-store setters", () => {
    const dialog = downloadDialog();
    const setDialog = vi.fn<(value: DialogStateUpdater) => void>();

    updateDownloadDialogField(setDialog, dialog, "rememberDefault", true);

    expect(setDialog).toHaveBeenCalledOnce();
    const updater = setDialog.mock.calls[0]![0];
    const next = typeof updater === "function" ? updater(dialog) : updater;
    expect(next).toEqual({ ...dialog, rememberDefault: true });
  });
});
