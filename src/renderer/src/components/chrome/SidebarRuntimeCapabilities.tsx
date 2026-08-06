import { AlertTriangle } from "lucide-react";
import type { ReactElement } from "react";
import {
  useRendererDesktopIntegration,
  useRendererKeyringAvailable,
} from "../../state/rendererSnapshotStore.js";
import { Badge } from "../ui/badge.js";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";
import { SidebarFooter } from "../ui/sidebar.js";

export function SidebarRuntimeCapabilities(): ReactElement | null {
  const desktopIntegration = useRendererDesktopIntegration();
  const keyringAvailable = useRendererKeyringAvailable();

  if (desktopIntegration === undefined || keyringAvailable === undefined) {
    return null;
  }

  return (
    <SidebarFooter aria-label="Runtime capabilities">
      <Badge aria-label={`Desktop integration: ${desktopIntegration}`} variant="outline">
        {desktopIntegration}
      </Badge>
      {keyringAvailable ? (
        <Badge aria-label="Secret storage: secure" variant="outline">
          secure storage
        </Badge>
      ) : (
        <Alert aria-label="Secret storage: plaintext consent required" variant="destructive">
          <AlertTriangle />
          <AlertTitle>Plaintext storage requires consent</AlertTitle>
          <AlertDescription>
            Secure credential storage is unavailable. Credentials are stored in the plaintext config
            file only after you explicitly accept it.
          </AlertDescription>
        </Alert>
      )}
    </SidebarFooter>
  );
}
