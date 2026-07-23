import type { ReactElement } from "react";
import {
  useRendererDesktopIntegration,
  useRendererKeyringAvailable,
} from "../../state/rendererSnapshotStore.js";
import { Badge } from "../ui/badge.js";
import { SidebarFooter } from "../ui/sidebar.js";

export function SidebarRuntimeCapabilities(): ReactElement | null {
  const desktopIntegration = useRendererDesktopIntegration();
  const keyringAvailable = useRendererKeyringAvailable();

  if (desktopIntegration === undefined || keyringAvailable === undefined) {
    return null;
  }

  const secretStorageLabel = keyringAvailable ? "keyring" : "plaintext fallback";

  return (
    <SidebarFooter aria-label="Runtime capabilities">
      <Badge aria-label={`Desktop integration: ${desktopIntegration}`} variant="outline">
        {desktopIntegration}
      </Badge>
      <Badge
        aria-label={`Secret storage: ${keyringAvailable ? "system keyring" : "plaintext fallback"}`}
        variant="outline"
      >
        {secretStorageLabel}
      </Badge>
    </SidebarFooter>
  );
}
