import type { ReactElement } from "react";
import {
  useRendererDesktopIntegration,
  useRendererKeyringAvailable,
} from "../../state/rendererSnapshotStore.js";
import { Badge } from "../ui/badge.js";

export function SidebarRuntimeCapabilities(): ReactElement | null {
  const desktopIntegration = useRendererDesktopIntegration();
  const keyringAvailable = useRendererKeyringAvailable();

  if (desktopIntegration === undefined || keyringAvailable === undefined) {
    return null;
  }

  const secretStorageLabel = keyringAvailable ? "keyring" : "plaintext fallback";

  return (
    <div className="capabilities" aria-label="Runtime capabilities">
      <Badge title={`Desktop integration: ${desktopIntegration}`} variant="outline">
        {desktopIntegration}
      </Badge>
      <Badge
        title={`Secret storage: ${keyringAvailable ? "system keyring" : "plaintext fallback"}`}
        variant="outline"
      >
        {secretStorageLabel}
      </Badge>
    </div>
  );
}
