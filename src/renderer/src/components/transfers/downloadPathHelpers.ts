import { localRelativePathForKey } from "../../../../shared/modelLocalPaths.js";
import type { DownloadRequest } from "../../../../shared/types.js";

export function suggestedDownloadFilePath(
  currentDestination: string,
  key: string,
  destinationKind: NonNullable<DownloadRequest["destinationKind"]>,
): string {
  if (destinationKind === "file" && currentDestination.trim()) {
    return currentDestination.trim();
  }
  const filename = key.split("/").filter(Boolean).at(-1) ?? "download";
  const directory = currentDestination.trim().replace(/\/+$/u, "");
  return directory ? `${directory}/${filename}` : filename;
}

export function localDownloadPath(destination: string, key: string, stripPrefix: string): string {
  const trimmed = destination.trim();
  const root = trimmed === "/" ? "/" : trimmed.replace(/\/+$/u, "");
  const relative = localRelativePathForKey(key, stripPrefix).join("/");
  if (root === "/") {
    return `/${relative}`;
  }
  return root ? `${root}/${relative}` : relative;
}
