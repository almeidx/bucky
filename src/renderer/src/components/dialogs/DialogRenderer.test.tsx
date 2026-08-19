/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetDialog, setDialog } from "../../state/dialogStore.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeConnection, makeSnapshot, makeTab } from "../app/appRenderPropsStateTestFixtures.js";
import { DialogRenderer } from "./DialogRenderer.js";
import type { DialogRendererProps } from "./DialogRenderer.types.js";

describe("DialogRenderer", () => {
  afterEach(() => {
    cleanup();
    resetDialog();
    resetRendererSnapshot();
  });

  it("renders connection edits in a plain dialog that removes the active tab's connection", async () => {
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    setRendererSnapshot(makeSnapshot(connection, tab));
    setDialog({ kind: "connection", connection });
    const props = dialogProps();

    render(<DialogRenderer {...props} />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    await userEvent.setup().click(screen.getByRole("button", { name: "Remove connection" }));

    expect(props.setDialog).toHaveBeenCalledWith({
      kind: "confirm-remove-connection",
      connection,
      source: {
        tabId: tab.id,
        connectionId: tab.connectionId,
        bucket: tab.bucket,
        prefix: tab.prefix,
      },
    });
  });

  it("routes destructive confirmations through the alert dialog frame", () => {
    const connection = makeConnection();
    setRendererSnapshot(makeSnapshot(connection, makeTab(connection.id)));
    setDialog({ connection, kind: "confirm-remove-connection" });

    render(<DialogRenderer {...dialogProps()} />);

    expect(screen.getByRole("alertdialog", { name: "Remove Connection" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

function dialogProps(): DialogRendererProps {
  const action = vi.fn<() => Promise<undefined>>(async () => undefined);
  return {
    importUnavailableMessage: "Imports unavailable.",
    setDialog: vi.fn<DialogRendererProps["setDialog"]>(),
    saveConnection: action,
    confirmDelete: action,
    confirmCreateObject: action,
    confirmRename: action,
    confirmTags: action,
    confirmMetadata: action,
    confirmPresign: action,
    copyPresignedUrl: vi.fn<DialogRendererProps["copyPresignedUrl"]>(),
    chooseDownloadFileDestination: action,
    chooseDownloadDestination: action,
    confirmDownload: action,
    confirmUpload: action,
    confirmLoadAll: action,
    confirmRowSoftCeiling: action,
    confirmRegionAdoption: action,
    confirmRemoveConnection: action,
    confirmDeleteBucket: action,
    importCandidate: action,
    loadImportCandidates: action,
    saveManualBucket: action,
    testConnection: action,
  };
}
