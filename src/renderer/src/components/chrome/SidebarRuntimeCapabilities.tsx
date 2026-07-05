import type { ReactElement } from "react";
import {
  useRendererDesktopIntegration,
  useRendererKeyringAvailable,
} from "../../state/rendererSnapshotStore.js";

export function SidebarRuntimeCapabilities(): ReactElement | null {
  const desktopIntegration = useRendererDesktopIntegration();
  const keyringAvailable = useRendererKeyringAvailable();

  if (desktopIntegration === undefined || keyringAvailable === undefined) {
    return null;
  }

  const secretStorageLabel = keyringAvailable ? "keyring" : "plaintext fallback";

  return (
    <div className="capabilities" aria-label="Runtime capabilities">
      <span title={`Desktop integration: ${desktopIntegration}`}>{desktopIntegration}</span>
      <span title={`Secret storage: ${keyringAvailable ? "system keyring" : "plaintext fallback"}`}>
        {secretStorageLabel}
      </span>
    </div>
  );
}
