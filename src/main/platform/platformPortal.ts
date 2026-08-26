import * as dbus from "dbus-next";
import { basename, dirname, isAbsolute } from "node:path";
import { commandExists, runCommandOutput } from "./platformCommands.js";
import { portalChooserOptions, type PortalOptions } from "./platformPortalOptions.js";
import {
  portalSelectionFromResponse,
  waitForPortalResponse,
  withPortalBus,
  type PortalSelectionResult,
} from "./platformPortalRequest.js";

export const PORTAL_DESTINATION = "org.freedesktop.portal.Desktop";
export const PORTAL_OBJECT_PATH = "/org/freedesktop/portal/desktop";
const PORTAL_FILE_CHOOSER_INTERFACE = "org.freedesktop.portal.FileChooser";
export const PORTAL_OPEN_URI_INTERFACE = "org.freedesktop.portal.OpenURI";

interface PortalFileChooser extends dbus.ClientInterface {
  OpenFile(parentWindow: string, title: string, options: PortalOptions): Promise<unknown>;
  SaveFile(parentWindow: string, title: string, options: PortalOptions): Promise<unknown>;
}

export type { PortalSelectionResult };

export async function portalInterfacesAvailable(...interfaces: string[]): Promise<boolean> {
  if (!(await commandExists("gdbus"))) {
    return false;
  }
  const result = await runCommandOutput("gdbus", [
    "introspect",
    "--session",
    "--dest",
    "org.freedesktop.portal.Desktop",
    "--object-path",
    "/org/freedesktop/portal/desktop",
  ]);
  return result.ok && interfaces.every((interfaceName) => result.stdout.includes(interfaceName));
}

async function portalFileChooserAvailable(): Promise<boolean> {
  return portalInterfacesAvailable(PORTAL_FILE_CHOOSER_INTERFACE);
}

export async function fullDesktopPortalAvailable(): Promise<boolean> {
  return portalInterfacesAvailable(PORTAL_FILE_CHOOSER_INTERFACE, PORTAL_OPEN_URI_INTERFACE);
}

export async function chooseDirectoryWithPortal(
  defaultPath?: string,
): Promise<PortalSelectionResult> {
  if (!(await portalFileChooserAvailable())) {
    return { status: "unavailable" };
  }
  try {
    return await withPortalBus(async (bus) => {
      const fileChooser = await portalFileChooser(bus);
      const handle = await fileChooser.OpenFile(
        "",
        "Choose download folder",
        portalChooserOptions({
          directory: true,
          currentFolder: defaultPath,
        }),
      );
      const response = await waitForPortalResponse(bus, PORTAL_DESTINATION, handle);
      return portalSelectionFromResponse(response);
    });
  } catch {
    return { status: "unavailable" };
  }
}

export async function chooseSavePathWithPortal(
  defaultPath?: string,
): Promise<PortalSelectionResult> {
  if (!(await portalFileChooserAvailable())) {
    return { status: "unavailable" };
  }
  try {
    return await withPortalBus(async (bus) => {
      const fileChooser = await portalFileChooser(bus);
      const handle = await fileChooser.SaveFile(
        "",
        "Save download",
        portalChooserOptions({
          currentFolder: defaultPath && isAbsolute(defaultPath) ? dirname(defaultPath) : undefined,
          currentName: defaultPath ? basename(defaultPath) : undefined,
        }),
      );
      const response = await waitForPortalResponse(bus, PORTAL_DESTINATION, handle);
      return portalSelectionFromResponse(response);
    });
  } catch {
    return { status: "unavailable" };
  }
}

async function portalFileChooser(bus: dbus.MessageBus): Promise<PortalFileChooser> {
  const object = await bus.getProxyObject(PORTAL_DESTINATION, PORTAL_OBJECT_PATH);
  return object.getInterface(PORTAL_FILE_CHOOSER_INTERFACE) as PortalFileChooser;
}
