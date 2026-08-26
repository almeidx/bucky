import { describe, expect, it } from "vitest";
import type { NativeMenuCommand } from "../../../shared/types.js";
import {
  type NativeMenuCommandRunnerContext,
  runNativeMenuCommand,
} from "./nativeMenuCommandRunner.js";
import {
  type PaletteCommandRunnerContext,
  runPaletteCommandAction,
} from "./usePaletteCommandActions.js";
import {
  activeConnection,
  activeTab,
  nativeContext,
  paletteContext,
  selectedRows,
} from "./commandActionRunnersTestHelpers.js";

type PaletteExpectation = (context: PaletteCommandRunnerContext) => void;
type NativeExpectation = (context: NativeMenuCommandRunnerContext) => void;

const paletteRoutes: [string, PaletteExpectation][] = [
  ["refresh", (context) => expect(context.refreshPrefix).toHaveBeenCalledWith(activeTab)],
  ["new-tab", (context) => expect(context.openNewTab).toHaveBeenCalledOnce()],
  ["close-tab", (context) => expect(context.closeActiveTab).toHaveBeenCalledOnce()],
  ["focus-path", (context) => expect(context.focusPathInput).toHaveBeenCalledOnce()],
  ["new-connection", (context) => expect(context.openNewConnectionDialog).toHaveBeenCalledOnce()],
  [
    "add-manual-bucket",
    (context) => expect(context.openManualBucketDialog).toHaveBeenCalledWith("command-palette"),
  ],
  [
    "edit-active-connection",
    (context) => {
      expect(context.openConnectionEditor).toHaveBeenCalledWith(activeConnection);
      expect(context.openConnectionEditor).toHaveBeenCalledOnce();
    },
  ],
  [
    "test-active-connection",
    (context) => {
      expect(context.openConnectionEditor).toHaveBeenCalledWith(activeConnection);
      expect(context.openConnectionEditor).toHaveBeenCalledOnce();
      expect(context.testConnectionFromEditor).toHaveBeenCalledWith(activeConnection);
    },
  ],
  ["import-connections", (context) => expect(context.loadImportCandidates).toHaveBeenCalledOnce()],
  ["toggle-inspector", (context) => expect(context.toggleInspector).toHaveBeenCalledOnce()],
  ["toggle-transfers", (context) => expect(context.toggleTransferDrawer).toHaveBeenCalledOnce()],
  [
    "refresh-buckets",
    (context) => expect(context.refreshBuckets).toHaveBeenCalledWith(activeConnection),
  ],
  ["open-diagnostics", (context) => expect(context.setDiagnosticsOpen).toHaveBeenCalledWith(true)],
  [
    "close-diagnostics",
    (context) => expect(context.setDiagnosticsOpen).toHaveBeenCalledWith(false),
  ],
  ["download", (context) => expect(context.requestDownload).toHaveBeenCalledWith()],
  ["download-options", (context) => expect(context.requestDownload).toHaveBeenCalledWith(true)],
  ["upload", (context) => expect(context.requestUpload).toHaveBeenCalledOnce()],
  ["delete-selection", (context) => expect(context.requestDelete).toHaveBeenCalledOnce()],
  ["rename-selection", (context) => expect(context.openRenameDialog).toHaveBeenCalledOnce()],
  [
    "copy-selection",
    (context) => expect(context.openCopySelectionDialog).toHaveBeenCalledWith(selectedRows),
  ],
  [
    "preview-object",
    (context) => expect(context.previewObject).toHaveBeenCalledWith("manifest.json"),
  ],
  ["edit-tags", (context) => expect(context.openTagsDialog).toHaveBeenCalledWith("manifest.json")],
  [
    "edit-metadata",
    (context) => expect(context.openMetadataDialog).toHaveBeenCalledWith("manifest.json"),
  ],
  [
    "presign-object",
    (context) => expect(context.openPresignDialog).toHaveBeenCalledWith("manifest.json"),
  ],
  ["select-all", (context) => expect(context.selectAllLoaded).toHaveBeenCalledOnce()],
  ["copy-key", (context) => expect(context.copySelection).toHaveBeenCalledWith("key")],
  ["copy-uri", (context) => expect(context.copySelection).toHaveBeenCalledWith("uri")],
  [
    "calculate-folder-size",
    (context) =>
      expect(context.calculateFolderSize).toHaveBeenCalledWith(selectedRows, {
        tabId: activeTab.id,
        connectionId: activeTab.connectionId,
        bucket: activeTab.bucket,
        prefix: activeTab.prefix,
      }),
  ],
  [
    "connection:connection-2",
    (context) => expect(context.selectConnection).toHaveBeenCalledWith("connection-2"),
  ],
  ["bucket:archive", (context) => expect(context.chooseBucket).toHaveBeenCalledWith("archive")],
  ["jump:logs/2026/", (context) => expect(context.jumpPath).toHaveBeenCalledWith("logs/2026/")],
];

const paletteGuards: [string, PaletteExpectation][] = [
  ["refresh-buckets", (context) => expect(context.refreshBuckets).not.toHaveBeenCalled()],
  [
    "edit-active-connection",
    (context) => expect(context.openConnectionEditor).not.toHaveBeenCalled(),
  ],
  [
    "test-active-connection",
    (context) => {
      expect(context.openConnectionEditor).not.toHaveBeenCalled();
      expect(context.testConnectionFromEditor).not.toHaveBeenCalled();
    },
  ],
  ["import-connections", (context) => expect(context.loadImportCandidates).not.toHaveBeenCalled()],
  ["preview-object", (context) => expect(context.previewObject).not.toHaveBeenCalled()],
  ["edit-tags", (context) => expect(context.openTagsDialog).not.toHaveBeenCalled()],
  ["edit-metadata", (context) => expect(context.openMetadataDialog).not.toHaveBeenCalled()],
  ["presign-object", (context) => expect(context.openPresignDialog).not.toHaveBeenCalled()],
  ["copy-key", (context) => expect(context.copySelection).not.toHaveBeenCalled()],
  ["copy-uri", (context) => expect(context.copySelection).not.toHaveBeenCalled()],
  [
    "calculate-folder-size",
    (context) => expect(context.calculateFolderSize).not.toHaveBeenCalled(),
  ],
];

const nativeRoutes: [NativeMenuCommand, NativeExpectation][] = [
  ["command-palette", (context) => expect(context.openCommandPalette).toHaveBeenCalledOnce()],
  ["new-connection", (context) => expect(context.openNewConnectionDialog).toHaveBeenCalledOnce()],
  [
    "edit-connection",
    (context) => expect(context.openConnectionEditor).toHaveBeenCalledWith(activeConnection),
  ],
  ["import-connections", (context) => expect(context.loadImportCandidates).toHaveBeenCalledOnce()],
  ["new-tab", (context) => expect(context.openNewTab).toHaveBeenCalledOnce()],
  ["close-tab", (context) => expect(context.closeActiveTab).toHaveBeenCalledOnce()],
  ["download", (context) => expect(context.requestDownload).toHaveBeenCalledOnce()],
  ["upload", (context) => expect(context.requestUpload).toHaveBeenCalledOnce()],
  [
    "copy-key",
    (context) => expect(context.copySelection).toHaveBeenCalledWith("key", selectedRows),
  ],
  [
    "copy-uri",
    (context) => expect(context.copySelection).toHaveBeenCalledWith("uri", selectedRows),
  ],
  ["rename-selection", (context) => expect(context.openSingleObjectRename).toHaveBeenCalledOnce()],
  ["delete-selection", (context) => expect(context.requestDelete).toHaveBeenCalledOnce()],
  ["select-all", (context) => expect(context.selectAllLoaded).toHaveBeenCalledOnce()],
  ["toggle-inspector", (context) => expect(context.toggleInspector).toHaveBeenCalledOnce()],
  ["toggle-transfers", (context) => expect(context.toggleTransferDrawer).toHaveBeenCalledOnce()],
  [
    "toggle-diagnostics",
    (context) => expect(context.setDiagnosticsOpen).toHaveBeenCalledWith(false),
  ],
  ["back", (context) => expect(context.navigateHistory).toHaveBeenCalledWith("back")],
  ["forward", (context) => expect(context.navigateHistory).toHaveBeenCalledWith("forward")],
  ["up", (context) => expect(context.navigateUp).toHaveBeenCalledOnce()],
  ["focus-path", (context) => expect(context.focusPathInput).toHaveBeenCalledOnce()],
  ["refresh", (context) => expect(context.refreshPrefix).toHaveBeenCalledWith(activeTab)],
];

const nativeGuards: [NativeMenuCommand, NativeExpectation][] = [
  ["edit-connection", (context) => expect(context.openConnectionEditor).not.toHaveBeenCalled()],
  ["import-connections", (context) => expect(context.loadImportCandidates).not.toHaveBeenCalled()],
  ["toggle-diagnostics", (context) => expect(context.setDiagnosticsOpen).not.toHaveBeenCalled()],
  ["refresh", (context) => expect(context.refreshPrefix).not.toHaveBeenCalled()],
];

const nativeTransientSurfaceGuards: [NativeMenuCommand, NativeExpectation][] = [
  ["command-palette", (context) => expect(context.openCommandPalette).not.toHaveBeenCalled()],
  ["close-tab", (context) => expect(context.closeActiveTab).not.toHaveBeenCalled()],
  ["refresh", (context) => expect(context.refreshPrefix).not.toHaveBeenCalled()],
  ["toggle-inspector", (context) => expect(context.toggleInspector).not.toHaveBeenCalled()],
];

describe("palette command routing", () => {
  it.each(paletteRoutes)("routes %s through current context", async (value, expectRouted) => {
    const context = paletteContext();

    await runPaletteCommandAction(context, value);

    expectRouted(context);
  });
});

describe("palette command guards", () => {
  it.each(paletteGuards)(
    "leaves %s inert without required active state",
    async (value, expectInert) => {
      const context = paletteContext({
        activeConnection: undefined,
        activeTab: { ...activeTab, bucket: undefined },
        importAvailable: false,
        selectedRows: [],
      });

      await runPaletteCommandAction(context, value);

      expectInert(context);
    },
  );

  it("leaves palette refresh inert without an active tab", async () => {
    const context = paletteContext({ activeTab: undefined });

    await runPaletteCommandAction(context, "refresh");

    expect(context.refreshPrefix).not.toHaveBeenCalled();
  });

  it("does not copy a native S3 URI without a bucket", async () => {
    const context = nativeContext({ activeTab: { ...activeTab, bucket: undefined } });

    await runNativeMenuCommand(context, "copy-uri");

    expect(context.copySelection).not.toHaveBeenCalled();
  });
});

describe("native menu command routing", () => {
  it.each(nativeRoutes)("routes %s through current context", async (command, expectRouted) => {
    const context = nativeContext();

    await runNativeMenuCommand(context, command);

    expectRouted(context);
  });

  it("opens diagnostics when the native diagnostics panel is closed", async () => {
    const context = nativeContext({ diagnosticsOpen: false });

    await runNativeMenuCommand(context, "toggle-diagnostics");

    expect(context.setDiagnosticsOpen).toHaveBeenCalledWith(true);
  });
});

describe("native menu command guards", () => {
  it.each(nativeGuards)("leaves unavailable %s inert", async (command, expectInert) => {
    const context = nativeContext({
      activeConnection: undefined,
      activeTab: undefined,
      diagnosticsOpen: undefined,
      importAvailable: false,
    });

    await runNativeMenuCommand(context, command);

    expectInert(context);
  });

  it.each(nativeTransientSurfaceGuards)(
    "leaves %s inert while a transient surface is open",
    async (command, expectInert) => {
      const context = nativeContext({ transientSurfaceOpen: true });

      await runNativeMenuCommand(context, command);

      expectInert(context);
    },
  );
});
