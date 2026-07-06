import { spawn } from "node:child_process";
import { open as openFile } from "node:fs/promises";
import {
  PORTAL_DESTINATION,
  PORTAL_OBJECT_PATH,
  PORTAL_OPEN_URI_INTERFACE,
  portalInterfacesAvailable,
} from "./platformPortal.js";
import { portalOptionsVariantText, portalRequestOptions } from "./platformPortalOptions.js";

export async function openPathWithPortal(
  path: string,
  options: { reveal: boolean },
): Promise<boolean> {
  if (!(await portalInterfacesAvailable(PORTAL_OPEN_URI_INTERFACE))) {
    return false;
  }
  const handle = await openFile(path, "r").catch(() => undefined);
  if (!handle) {
    return false;
  }
  try {
    return await callPortalOpenUriWithFd(handle.fd, options.reveal ? "OpenDirectory" : "OpenFile");
  } catch {
    return false;
  } finally {
    await handle.close().catch(() => undefined);
  }
}

function callPortalOpenUriWithFd(
  fd: number,
  method: "OpenFile" | "OpenDirectory",
): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(
      "gdbus",
      [
        "call",
        "--session",
        "--dest",
        PORTAL_DESTINATION,
        "--object-path",
        PORTAL_OBJECT_PATH,
        "--method",
        `${PORTAL_OPEN_URI_INTERFACE}.${method}`,
        "",
        "3",
        portalOptionsVariantText(portalRequestOptions()),
      ],
      { stdio: ["ignore", "ignore", "ignore", fd] },
    );
    child.on("close", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}
