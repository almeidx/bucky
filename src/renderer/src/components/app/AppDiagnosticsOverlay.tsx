import type { ComponentProps, ReactElement } from "react";
import {
  useRendererDiagnostics,
  useRendererDiagnosticsOpen,
  useRendererConnections,
  useRendererVerboseLogging,
} from "../../state/rendererSnapshotStore.js";
import { DiagnosticsPanel } from "../diagnostics/DiagnosticsPanel.js";

type DiagnosticsPanelProps = ComponentProps<typeof DiagnosticsPanel>;

interface AppDiagnosticsOverlayProps {
  onSetOpen: DiagnosticsPanelProps["onSetOpen"];
  onVerboseLoggingChange: DiagnosticsPanelProps["onVerboseLoggingChange"];
}

export function AppDiagnosticsOverlay({
  onSetOpen,
  onVerboseLoggingChange,
}: AppDiagnosticsOverlayProps): ReactElement {
  const diagnostics = useRendererDiagnostics();
  const connections = useRendererConnections();
  const open = useRendererDiagnosticsOpen();
  const verboseLogging = useRendererVerboseLogging();

  return (
    <DiagnosticsPanel
      diagnostics={diagnostics}
      connections={connections}
      open={open}
      verboseLogging={verboseLogging}
      onSetOpen={onSetOpen}
      onVerboseLoggingChange={onVerboseLoggingChange}
    />
  );
}
