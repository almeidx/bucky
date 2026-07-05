import { describe, expect, it } from "vitest";
import * as core from "./rendererSnapshotStoreCore.js";
import * as selectors from "./rendererSnapshotSelectors.js";
import * as barrel from "./rendererSnapshotStore.js";

describe("rendererSnapshotStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.INITIAL_RENDERER_SNAPSHOT_STATE).toBe(core.INITIAL_RENDERER_SNAPSHOT_STATE);
    expect(barrel.rendererSnapshotStore).toBe(core.rendererSnapshotStore);
    expect(barrel.resetRendererSnapshot).toBe(core.resetRendererSnapshot);
    expect(barrel.setRendererSnapshot).toBe(core.setRendererSnapshot);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useRendererActiveConnection).toBe(selectors.useRendererActiveConnection);
    expect(barrel.useRendererActiveTab).toBe(selectors.useRendererActiveTab);
    expect(barrel.useRendererCapabilityWarnings).toBe(selectors.useRendererCapabilityWarnings);
    expect(barrel.useRendererConnections).toBe(selectors.useRendererConnections);
    expect(barrel.useRendererDesktopIntegration).toBe(selectors.useRendererDesktopIntegration);
    expect(barrel.useRendererDiagnostics).toBe(selectors.useRendererDiagnostics);
    expect(barrel.useRendererDiagnosticsOpen).toBe(selectors.useRendererDiagnosticsOpen);
    expect(barrel.useRendererImportAvailable).toBe(selectors.useRendererImportAvailable);
    expect(barrel.useRendererKeyringAvailable).toBe(selectors.useRendererKeyringAvailable);
    expect(barrel.useRendererLayout).toBe(selectors.useRendererLayout);
    expect(barrel.useRendererRowSoftCeiling).toBe(selectors.useRendererRowSoftCeiling);
    expect(barrel.useRendererSnapshot).toBe(selectors.useRendererSnapshot);
    expect(barrel.useRendererSnapshotState).toBe(selectors.useRendererSnapshotState);
    expect(barrel.useRendererTabs).toBe(selectors.useRendererTabs);
    expect(barrel.useRendererVerboseLogging).toBe(selectors.useRendererVerboseLogging);
    expect(barrel.useRendererWorkspaceLayout).toBe(selectors.useRendererWorkspaceLayout);
  });
});
