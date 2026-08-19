/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PaletteAction } from "../../commands/paletteActions.js";
import { resetBucketList, setBuckets } from "../../state/bucketListStore.js";
import { openCommandPalette, resetCommandPalette } from "../../state/commandPaletteStore.js";
import { resetAppUi, setOpeningBucket } from "../../state/appUiStore.js";
import { resetObjectListFocus } from "../../state/objectListFocusStore.js";
import { resetObjectPage } from "../../state/objectPageStore.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeConnection, makeSnapshot, makeTab } from "./appRenderPropsTestHelpers.js";
import { AppCommandPaletteOverlay } from "./AppCommandPaletteOverlay.js";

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

describe("AppCommandPaletteOverlay", () => {
  afterEach(() => {
    cleanup();
    commandPaletteMock.mockClear();
    resetBucketList();
    resetAppUi();
    resetCommandPalette();
    resetObjectListFocus();
    resetObjectPage();
    resetRendererSnapshot();
  });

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

    render(
      <AppCommandPaletteOverlay
        setQuery={vi.fn<(value: string) => void>()}
        onClose={vi.fn<() => void>()}
        onAction={vi.fn<(value: string) => Promise<void>>(async () => undefined)}
      />,
    );

    expect(commandPaletteMock).toHaveBeenCalledOnce();
    const actions = commandPaletteMock.mock.calls[0]?.[0].actions ?? [];
    expect(actions).toEqual(
      expect.arrayContaining([
        { value: "close-diagnostics", label: "Close Diagnostics" },
        expect.objectContaining({
          current: true,
          value: `connection:${connection.id}`,
          label: "AWS",
          metadata: "AWS S3 · us-east-1 · AKIA...TEST",
        }),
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

  it("does not render command palette actions before the renderer snapshot is ready", () => {
    openCommandPalette();

    render(
      <AppCommandPaletteOverlay
        setQuery={vi.fn<(value: string) => void>()}
        onClose={vi.fn<() => void>()}
        onAction={vi.fn<(value: string) => Promise<void>>(async () => undefined)}
      />,
    );

    expect(commandPaletteMock).not.toHaveBeenCalled();
  });

  it("does not render command palette actions while the palette is closed", () => {
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    setRendererSnapshot(makeSnapshot(connection, tab));

    render(
      <AppCommandPaletteOverlay
        setQuery={vi.fn<(value: string) => void>()}
        onClose={vi.fn<() => void>()}
        onAction={vi.fn<(value: string) => Promise<void>>(async () => undefined)}
      />,
    );

    expect(commandPaletteMock).not.toHaveBeenCalled();
  });
});
