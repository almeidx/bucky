/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DiagnosticEntry } from "../../../../shared/types.js";
import type { PaletteAction } from "../../commands/paletteActions.js";
import { resetAppUi, setOpeningBucket } from "../../state/appUiStore.js";
import { resetBucketList, setBuckets } from "../../state/bucketListStore.js";
import { openCommandPalette, resetCommandPalette } from "../../state/commandPaletteStore.js";
import {
  resetObjectDetails,
  setPreview,
  setPreviewTarget,
} from "../../state/objectDetailsStore.js";
import { resetObjectListFocus } from "../../state/objectListFocusStore.js";
import { resetObjectPage } from "../../state/objectPageStore.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { resetRequestLifecycle, setPreviewRequest } from "../../state/requestLifecycleStore.js";
import { previewResult } from "../preview/previewOverlayModelTestFixtures.js";
import { diagnosticsProps } from "./appRenderPropsOverlayTestHelpers.js";
import { makeConnection, makeSnapshot, makeTab } from "./appRenderPropsStateTestFixtures.js";
import { AppCommandPaletteOverlay } from "./AppCommandPaletteOverlay.js";
import { AppDiagnosticsOverlay } from "./AppDiagnosticsOverlay.js";
import { AppPreviewOverlay } from "./AppPreviewOverlay.js";

interface CommandPaletteProps {
  actions: PaletteAction[];
  query: string;
  setQuery(value: string): void;
  onClose(): void;
  onAction(value: string): Promise<void>;
}

const commandPaletteMock = vi.hoisted(() =>
  vi.fn((props: CommandPaletteProps) => {
    void props;
    return null;
  }),
);

vi.mock("../command/CommandPalette.js", () => ({
  CommandPalette: commandPaletteMock,
}));

afterEach(() => {
  cleanup();
  commandPaletteMock.mockClear();
  resetAppUi();
  resetBucketList();
  resetCommandPalette();
  resetObjectDetails();
  resetObjectListFocus();
  resetObjectPage();
  resetRendererSnapshot();
  resetRequestLifecycle();
});

describe("AppCommandPaletteOverlay", () => {
  it("builds palette actions from renderer snapshot and bucket stores", () => {
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    const snapshot = makeSnapshot(connection, tab);
    setRendererSnapshot({
      ...snapshot,
      capabilities: {
        ...snapshot.capabilities,
        importAwsReadable: true,
        importRcloneReadable: false,
      },
      state: {
        ...snapshot.state,
        layout: {
          ...snapshot.state.layout,
          diagnosticsOpen: true,
        },
      },
    });
    setBuckets([
      {
        name: "demo-bucket",
        status: "verified",
        manuallyPinned: false,
      },
    ]);
    setOpeningBucket({
      bucket: "demo-bucket",
      connectionId: connection.id,
      tabId: tab.id,
    });
    openCommandPalette();

    render(<AppCommandPaletteOverlay {...paletteActions()} />);

    expect(commandPaletteMock).toHaveBeenCalledOnce();
    const actions = commandPaletteMock.mock.calls[0]?.[0].actions ?? [];
    expect(actions).toEqual(
      expect.arrayContaining([
        { value: "close-diagnostics", label: "Close Diagnostics" },
        {
          current: true,
          pending: true,
          value: "bucket:demo-bucket",
          label: "Open Bucket: demo-bucket",
        },
        { value: "import-connections", label: "Import Connections" },
      ]),
    );
    expect(actions).not.toContainEqual({ value: "open-diagnostics", label: "Open Diagnostics" });
  });

  it.each([
    ["before the renderer snapshot is ready", (): void => openCommandPalette()],
    [
      "while the palette is closed",
      (): void => {
        const connection = makeConnection();
        setRendererSnapshot(makeSnapshot(connection, makeTab(connection.id)));
      },
    ],
  ])("does not render command palette actions %s", (_label, seedStores) => {
    seedStores();

    render(<AppCommandPaletteOverlay {...paletteActions()} />);

    expect(commandPaletteMock).not.toHaveBeenCalled();
  });
});

describe("AppDiagnosticsOverlay", () => {
  it("renders diagnostics panel state from the renderer snapshot store", () => {
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    const diagnostic: DiagnosticEntry = {
      id: "diag-1",
      at: "2026-07-01T00:00:00.000Z",
      operation: "list-prefix",
      message: "Provider denied the request.",
      raw: '{"authorization":"[REDACTED]"}',
    };
    const snapshot = makeSnapshot(connection, tab);
    setRendererSnapshot({
      ...snapshot,
      config: { ...snapshot.config, verboseLogging: true },
      state: {
        ...snapshot.state,
        layout: { ...snapshot.state.layout, diagnosticsOpen: true },
      },
      diagnostics: [diagnostic],
    });

    render(<AppDiagnosticsOverlay {...diagnosticsProps()} />);

    const panel = screen.getByRole("dialog", { name: "Diagnostics" });
    expect(within(panel).getByLabelText("Verbose logging")).toBeChecked();
    expect(within(panel).getByText("File logging includes debug details.")).toBeInTheDocument();
    expect(within(panel).getByText("List prefix")).toBeInTheDocument();
    expect(within(panel).getByText("Provider denied the request.")).toBeInTheDocument();
  });

  it("renders nothing while closed because the trigger belongs to the workspace toolbar", () => {
    const { container } = render(<AppDiagnosticsOverlay {...diagnosticsProps()} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("dialog", { name: "Diagnostics" })).not.toBeInTheDocument();
  });
});

describe("AppPreviewOverlay", () => {
  it("renders nothing without preview state", () => {
    render(<AppPreviewOverlay {...previewActions()} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("subscribes to object preview state and wraps download actions", () => {
    const actions = previewActions();
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    const source = {
      tabId: tab.id,
      connectionId: connection.id,
      bucket: tab.bucket!,
      prefix: tab.prefix,
    };
    setRendererSnapshot(makeSnapshot(connection, tab));
    setPreview(previewResult({ kind: "unsupported", text: undefined, title: "archive.bin" }));
    setPreviewTarget({ key: "archive.bin", source });

    render(<AppPreviewOverlay {...actions} />);

    expect(screen.getByRole("dialog", { name: "archive.bin" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "archive.bin" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Download object" }));

    expect(actions.requestDownload).toHaveBeenCalledWith(
      false,
      [
        {
          id: "object:archive.bin",
          type: "object",
          key: "archive.bin",
          displayName: "archive.bin",
        },
      ],
      source,
    );
  });

  it("subscribes to pending preview request state", () => {
    setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" });

    render(<AppPreviewOverlay {...previewActions()} />);

    expect(screen.getByRole("dialog", { name: "logs/app.log" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "logs/app.log" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel preview" })).toBeEnabled();
  });
});

function paletteActions(): ComponentProps<typeof AppCommandPaletteOverlay> {
  return {
    setQuery: vi.fn<(value: string) => void>(),
    onClose: vi.fn<() => void>(),
    onAction: vi.fn<(value: string) => Promise<void>>(async () => undefined),
  };
}

function previewActions(): ComponentProps<typeof AppPreviewOverlay> {
  return {
    onCancel: vi.fn<() => void>(),
    onClose: vi.fn<() => void>(),
    requestDownload: vi.fn<ComponentProps<typeof AppPreviewOverlay>["requestDownload"]>(),
  };
}
