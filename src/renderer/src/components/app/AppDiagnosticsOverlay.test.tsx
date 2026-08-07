/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DiagnosticEntry } from "../../../../shared/types.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeConnection, makeSnapshot, makeTab } from "./appRenderPropsStateTestFixtures.js";
import { AppDiagnosticsOverlay } from "./AppDiagnosticsOverlay.js";

describe("AppDiagnosticsOverlay", () => {
  afterEach(() => {
    cleanup();
    resetRendererSnapshot();
  });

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

    render(
      <AppDiagnosticsOverlay
        onSetOpen={vi.fn<() => Promise<void>>(async () => undefined)}
        onVerboseLoggingChange={vi.fn<() => Promise<void>>(async () => undefined)}
      />,
    );

    const panel = screen.getByRole("dialog", { name: "Diagnostics" });
    expect(within(panel).getByLabelText("Verbose logging")).toBeChecked();
    expect(within(panel).getByText("Debug log lines are enabled.")).toBeInTheDocument();
    expect(within(panel).getByText("list-prefix")).toBeInTheDocument();
    expect(within(panel).getByText("Provider denied the request.")).toBeInTheDocument();
  });

  it("renders nothing while closed because the trigger belongs to the workspace toolbar", () => {
    const { container } = render(
      <AppDiagnosticsOverlay
        onSetOpen={vi.fn<() => Promise<void>>(async () => undefined)}
        onVerboseLoggingChange={vi.fn<() => Promise<void>>(async () => undefined)}
      />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("dialog", { name: "Diagnostics" })).not.toBeInTheDocument();
  });
});
