/* oxlint-disable jsx-a11y/prefer-tag-over-role -- The stock ItemGroup is a div role=list, so its Item children need matching listitem roles. */
import {
  CircleCheck,
  MonitorCog,
  Route,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import type { ReactElement } from "react";
import type { DesktopIntegrationMode } from "../../../../shared/types.js";
import {
  useRendererDesktopIntegration,
  useRendererKeyringAvailable,
} from "../../state/rendererSnapshotStore.js";
import { Badge } from "../ui/badge.js";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "../ui/item.js";
import {
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarSeparator,
} from "../ui/sidebar.js";

const DESKTOP_INTEGRATION_PRESENTATION: Record<
  DesktopIntegrationMode,
  { label: string; status: "Preferred" | "Fallback" }
> = {
  portal: { label: "Desktop portal", status: "Preferred" },
  "xdg-open": { label: "XDG desktop opener", status: "Fallback" },
  "electron-shell": { label: "Electron shell", status: "Fallback" },
};

export function SidebarRuntimeCapabilities(): ReactElement | null {
  const desktopIntegration = useRendererDesktopIntegration();
  const keyringAvailable = useRendererKeyringAvailable();

  if (desktopIntegration === undefined || keyringAvailable === undefined) {
    return null;
  }

  const desktopPresentation = DESKTOP_INTEGRATION_PRESENTATION[desktopIntegration];

  return (
    <>
      <SidebarSeparator />
      <SidebarFooter aria-labelledby="runtime-status-title" role="region">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel
            className="px-0"
            render={<h2 id="runtime-status-title">Runtime status</h2>}
          />
          <SidebarGroupContent>
            <ItemGroup aria-label="Runtime capabilities">
              <Item
                aria-label={`Desktop integration: ${desktopPresentation.label}, ${desktopPresentation.status.toLowerCase()}`}
                role="listitem"
                size="xs"
                variant="muted"
              >
                <ItemMedia variant="icon">
                  <MonitorCog aria-hidden="true" />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>
                    <span>Desktop actions</span>
                    <Badge variant="outline">
                      {desktopPresentation.status === "Preferred" ? (
                        <CircleCheck aria-hidden="true" data-icon="inline-start" />
                      ) : (
                        <Route aria-hidden="true" data-icon="inline-start" />
                      )}
                      {desktopPresentation.status}
                    </Badge>
                  </ItemTitle>
                  <ItemDescription>{desktopPresentation.label}</ItemDescription>
                </ItemContent>
              </Item>
              <Item
                aria-label={
                  keyringAvailable
                    ? "Credential storage: encrypted with Electron safeStorage, secure"
                    : "Credential storage: safeStorage unavailable, plaintext consent required"
                }
                role="listitem"
                size="xs"
                variant="muted"
              >
                <ItemMedia variant="icon">
                  {keyringAvailable ? (
                    <ShieldCheck aria-hidden="true" />
                  ) : (
                    <ShieldAlert aria-hidden="true" />
                  )}
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>
                    <span>Credentials</span>
                    <Badge variant={keyringAvailable ? "secondary" : "destructive"}>
                      {keyringAvailable ? (
                        <CircleCheck aria-hidden="true" data-icon="inline-start" />
                      ) : (
                        <TriangleAlert aria-hidden="true" data-icon="inline-start" />
                      )}
                      {keyringAvailable ? "Secure" : "Consent required"}
                    </Badge>
                  </ItemTitle>
                  <ItemDescription>
                    {keyringAvailable
                      ? "Encrypted with Electron safeStorage"
                      : "safeStorage unavailable; plaintext requires consent"}
                  </ItemDescription>
                </ItemContent>
              </Item>
            </ItemGroup>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarFooter>
    </>
  );
}
