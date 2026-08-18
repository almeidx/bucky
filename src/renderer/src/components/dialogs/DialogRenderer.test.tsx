/* @vitest-environment happy-dom */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { resetDialog, setDialog } from "../../state/dialogStore.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeConnection, makeSnapshot, makeTab } from "../app/appRenderPropsStateTestFixtures.js";
import { DialogRenderer } from "./DialogRenderer.js";
import type { DialogRendererContentProps, DialogRendererProps } from "./DialogRenderer.types.js";

const dialogContentMock = vi.hoisted(() => vi.fn<(props: DialogRendererContentProps) => void>());
const renderedDialogKinds = vi.hoisted(() => vi.fn<(kind: string) => void>());
const confirmationFrameMock = vi.hoisted(() => vi.fn<(kind: string) => void>());

vi.mock("./DialogContent.js", () => ({
  DialogContent({
    dialog,
    props,
  }: {
    dialog: { kind: string };
    props: DialogRendererContentProps;
  }) {
    dialogContentMock(props);
    renderedDialogKinds(dialog.kind);
    return null;
  },
}));

vi.mock("./DialogFrame.js", () => ({
  DialogFrame({ children }: { children: ReactNode }) {
    return children;
  },
}));

vi.mock("./ConfirmationDialogFrame.js", () => ({
  ConfirmationDialogFrame({ children, dialog }: { children: ReactNode; dialog: { kind: string } }) {
    confirmationFrameMock(dialog.kind);
    return children;
  },
}));

describe("DialogRenderer", () => {
  afterEach(() => {
    cleanup();
    dialogContentMock.mockClear();
    renderedDialogKinds.mockClear();
    confirmationFrameMock.mockClear();
    resetDialog();
    resetRendererSnapshot();
  });

  it("derives connection removal sources from the active renderer tab", () => {
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    setRendererSnapshot(makeSnapshot(connection, tab));
    setDialog({ kind: "connection" });

    render(<DialogRenderer {...dialogProps()} />);

    expect(dialogContentMock).toHaveBeenCalledOnce();
    expect(dialogContentMock.mock.calls[0]?.[0].connectionRemovalSource).toEqual({
      tabId: tab.id,
      connectionId: tab.connectionId,
      bucket: tab.bucket,
      prefix: tab.prefix,
    });
    expect(confirmationFrameMock).not.toHaveBeenCalled();
  });

  it("routes destructive confirmations through the alert dialog frame", () => {
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    setRendererSnapshot(makeSnapshot(connection, tab));
    setDialog({ connection, kind: "confirm-remove-connection" });

    render(<DialogRenderer {...dialogProps()} />);

    expect(confirmationFrameMock).toHaveBeenCalledOnce();
    expect(confirmationFrameMock).toHaveBeenCalledWith("confirm-remove-connection");
  });
});

function dialogProps(): DialogRendererProps {
  return {
    importUnavailableMessage: "Imports unavailable.",
    setDialog: vi.fn<DialogRendererProps["setDialog"]>(),
    saveConnection: vi.fn<DialogRendererProps["saveConnection"]>(async () => undefined),
    confirmDelete: vi.fn<DialogRendererProps["confirmDelete"]>(async () => undefined),
    confirmCreateObject: vi.fn<DialogRendererProps["confirmCreateObject"]>(async () => undefined),
    confirmRename: vi.fn<DialogRendererProps["confirmRename"]>(async () => undefined),
    confirmTags: vi.fn<DialogRendererProps["confirmTags"]>(async () => undefined),
    confirmMetadata: vi.fn<DialogRendererProps["confirmMetadata"]>(async () => undefined),
    confirmPresign: vi.fn<DialogRendererProps["confirmPresign"]>(async () => undefined),
    copyPresignedUrl: vi.fn<DialogRendererProps["copyPresignedUrl"]>(),
    chooseDownloadFileDestination: vi.fn<DialogRendererProps["chooseDownloadFileDestination"]>(
      async () => undefined,
    ),
    chooseDownloadDestination: vi.fn<DialogRendererProps["chooseDownloadDestination"]>(
      async () => undefined,
    ),
    confirmDownload: vi.fn<DialogRendererProps["confirmDownload"]>(async () => undefined),
    confirmUpload: vi.fn<DialogRendererProps["confirmUpload"]>(async () => undefined),
    confirmLoadAll: vi.fn<DialogRendererProps["confirmLoadAll"]>(async () => undefined),
    confirmRowSoftCeiling: vi.fn<DialogRendererProps["confirmRowSoftCeiling"]>(
      async () => undefined,
    ),
    confirmRegionAdoption: vi.fn<DialogRendererProps["confirmRegionAdoption"]>(
      async () => undefined,
    ),
    confirmRemoveConnection: vi.fn<DialogRendererProps["confirmRemoveConnection"]>(
      async () => undefined,
    ),
    confirmDeleteBucket: vi.fn<DialogRendererProps["confirmDeleteBucket"]>(async () => undefined),
    importCandidate: vi.fn<DialogRendererProps["importCandidate"]>(async () => undefined),
    loadImportCandidates: vi.fn<DialogRendererProps["loadImportCandidates"]>(async () => undefined),
    saveManualBucket: vi.fn<DialogRendererProps["saveManualBucket"]>(async () => undefined),
    testConnection: vi.fn<DialogRendererProps["testConnection"]>(async () => undefined),
  };
}
