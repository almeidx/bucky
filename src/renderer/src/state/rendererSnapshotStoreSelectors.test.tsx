/* @vitest-environment happy-dom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  resetRendererSnapshot,
  setRendererSnapshot,
  useRendererActiveConnection,
  useRendererActiveTab,
  useRendererCapabilityWarnings,
  useRendererConnections,
  useRendererImportAvailable,
  useRendererLayout,
  useRendererRowSoftCeiling,
} from "./rendererSnapshotStore.js";
import {
  makeConnection,
  makeSnapshot,
  makeTab,
} from "../components/app/appRenderPropsTestHelpers.js";

describe("rendererSnapshotStore selectors", () => {
  afterEach(() => {
    cleanup();
    resetRendererSnapshot();
  });

  it("returns stable chrome-action defaults before the renderer snapshot is ready", () => {
    render(<SnapshotSelectorProbe />);

    expect(readProbe()).toEqual({
      activeConnectionName: null,
      activeTabBucket: null,
      capabilityWarnings: [],
      connectionCount: 0,
      importAvailable: false,
      layout: undefined,
      rowSoftCeiling: undefined,
    });
  });

  it("selects chrome-action values from the renderer snapshot", () => {
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    const snapshot = makeSnapshot(connection, tab);
    setRendererSnapshot({
      ...snapshot,
      capabilities: {
        ...snapshot.capabilities,
        importAwsReadable: false,
        importRcloneReadable: true,
        warnings: ["Desktop integration fallback active."],
      },
      config: {
        ...snapshot.config,
        rowSoftCeiling: 5_000,
      },
      state: {
        ...snapshot.state,
        layout: {
          ...snapshot.state.layout,
          diagnosticsOpen: true,
          inspectorOpen: false,
          transferDrawerOpen: true,
        },
      },
    });

    render(<SnapshotSelectorProbe />);

    expect(readProbe()).toEqual({
      activeConnectionName: "AWS",
      activeTabBucket: "demo-bucket",
      capabilityWarnings: ["Desktop integration fallback active."],
      connectionCount: 1,
      importAvailable: true,
      layout: {
        diagnosticsOpen: true,
        inspectorOpen: false,
        transferDrawerOpen: true,
      },
      rowSoftCeiling: 5_000,
    });
  });
});

function SnapshotSelectorProbe(): React.JSX.Element {
  const activeConnection = useRendererActiveConnection();
  const activeTab = useRendererActiveTab();
  const capabilityWarnings = useRendererCapabilityWarnings();
  const connections = useRendererConnections();
  const importAvailable = useRendererImportAvailable();
  const layout = useRendererLayout();
  const rowSoftCeiling = useRendererRowSoftCeiling();
  return (
    <output data-testid="snapshot-selectors">
      {JSON.stringify({
        activeConnectionName: activeConnection?.displayName ?? null,
        activeTabBucket: activeTab?.bucket ?? null,
        capabilityWarnings,
        connectionCount: connections.length,
        importAvailable,
        layout,
        rowSoftCeiling,
      })}
    </output>
  );
}

function readProbe(): unknown {
  return JSON.parse(screen.getByTestId("snapshot-selectors").textContent ?? "{}");
}
