import { describe, expect, it } from "vitest";
import * as base from "./rendererSnapshotBaseSelectors.js";
import * as capabilities from "./rendererSnapshotCapabilitySelectors.js";
import * as connections from "./rendererSnapshotConnectionSelectors.js";
import * as diagnostics from "./rendererSnapshotDiagnosticsSelectors.js";
import * as layout from "./rendererSnapshotLayoutSelectors.js";
import * as barrel from "./rendererSnapshotSelectors.js";

describe("rendererSnapshotSelectors barrel", () => {
  it("keeps base selector exports wired to the split modules", () => {
    expect(barrel.useRendererSnapshot).toBe(base.useRendererSnapshot);
    expect(barrel.useRendererSnapshotState).toBe(base.useRendererSnapshotState);
  });

  it("keeps connection selector exports wired to the split modules", () => {
    expect(barrel.useRendererActiveConnection).toBe(connections.useRendererActiveConnection);
    expect(barrel.useRendererActiveTab).toBe(connections.useRendererActiveTab);
    expect(barrel.useRendererConnections).toBe(connections.useRendererConnections);
    expect(barrel.useRendererTabs).toBe(connections.useRendererTabs);
  });

  it("keeps capability selector exports wired to the split modules", () => {
    expect(barrel.useRendererCapabilityWarnings).toBe(capabilities.useRendererCapabilityWarnings);
    expect(barrel.useRendererDesktopIntegration).toBe(capabilities.useRendererDesktopIntegration);
    expect(barrel.useRendererImportAvailable).toBe(capabilities.useRendererImportAvailable);
    expect(barrel.useRendererKeyringAvailable).toBe(capabilities.useRendererKeyringAvailable);
  });

  it("keeps layout selector exports wired to the split modules", () => {
    expect(barrel.useRendererLayout).toBe(layout.useRendererLayout);
    expect(barrel.useRendererRowSoftCeiling).toBe(layout.useRendererRowSoftCeiling);
    expect(barrel.useRendererWorkspaceLayout).toBe(layout.useRendererWorkspaceLayout);
  });

  it("keeps diagnostics selector exports wired to the split modules", () => {
    expect(barrel.useRendererDiagnostics).toBe(diagnostics.useRendererDiagnostics);
    expect(barrel.useRendererDiagnosticsOpen).toBe(diagnostics.useRendererDiagnosticsOpen);
    expect(barrel.useRendererVerboseLogging).toBe(diagnostics.useRendererVerboseLogging);
  });
});
