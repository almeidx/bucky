import type { CreateObjectKind } from "./types.js";

const MAX_S3_KEY_BYTES = 1_024;
const UNSAFE_NAME_CHARACTERS = /[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;

export function createObjectNameError(
  name: string,
  prefix: string,
  kind: CreateObjectKind,
): string | undefined {
  if (name.length === 0) {
    return `Enter a ${kind === "folder" ? "folder" : "file"} name.`;
  }
  if (name.trim() !== name) {
    return "Names cannot start or end with whitespace.";
  }
  if (name === "." || name === "..") {
    return "Choose a name other than “.” or “..”.";
  }
  if (name.includes("/")) {
    return "Names cannot contain a slash.";
  }
  if (UNSAFE_NAME_CHARACTERS.test(name)) {
    return "Names cannot contain control or bidirectional formatting characters.";
  }
  const key = `${prefix}${name}${kind === "folder" ? "/" : ""}`;
  if (new TextEncoder().encode(key).length > MAX_S3_KEY_BYTES) {
    return "The full object key must be at most 1,024 UTF-8 bytes.";
  }
  return undefined;
}

export function createObjectKey(prefix: string, name: string, kind: CreateObjectKind): string {
  if (typeof prefix !== "string") {
    throw new Error("Prefix must be a string.");
  }
  if (prefix.length > 0 && !prefix.endsWith("/")) {
    throw new Error("Prefix must be empty or end with a slash.");
  }
  const error = createObjectNameError(name, prefix, kind);
  if (error) {
    throw new Error(error);
  }
  return `${prefix}${name}${kind === "folder" ? "/" : ""}`;
}
