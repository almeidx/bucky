import { sanitizeControlText } from "./modelTextEscaping.js";

export function sanitizeLocalPathSegment(segment: string): string {
  const cleaned = sanitizeControlText(segment)
    .replaceAll("\n", "_")
    .replaceAll("\r", "_")
    .replaceAll("\t", "_")
    .replaceAll("\\", "_")
    .replaceAll("/", "_")
    .replaceAll("..", "_")
    .trim();
  return isReservedLocalPathName(cleaned) ? "_" : cleaned;
}

export function localRelativePathForKey(key: string, stripPrefix = ""): string[] {
  const relative = stripPrefix && key.startsWith(stripPrefix) ? key.slice(stripPrefix.length) : key;
  const parts = relative.split("/").filter(Boolean).map(sanitizeLocalPathSegment);
  return parts.length > 0 ? parts : ["_"];
}

function isReservedLocalPathName(name: string): boolean {
  const baseName = name.split(".")[0]!.toUpperCase();
  return (
    baseName === "" ||
    baseName === "CON" ||
    baseName === "PRN" ||
    baseName === "AUX" ||
    baseName === "NUL" ||
    /^COM[1-9]$/u.test(baseName) ||
    /^LPT[1-9]$/u.test(baseName)
  );
}
