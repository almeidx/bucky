import type { ObjectRow } from "../../../shared/types.js";

export function formatRowType(type: ObjectRow["type"]): string {
  if (type === "folder-marker") {
    return "Folder marker";
  }
  return type === "prefix" ? "Prefix" : "Object";
}

export function formatRowTypeForDisplay(row: ObjectRow): string {
  if (row.type !== "object") {
    return formatRowType(row.type);
  }
  return formatObjectKindLabel(row.key, row.contentType);
}

export function formatObjectKindLabel(key: string, contentType?: string): string {
  const normalizedType = contentType?.split(";", 1)[0]?.trim().toLowerCase();
  const normalizedKey = key.toLowerCase();
  if (
    normalizedType === "application/json" ||
    normalizedType?.endsWith("+json") ||
    normalizedKey.endsWith(".json")
  ) {
    return "JSON file";
  }
  if (
    normalizedKey.endsWith(".mdx") ||
    normalizedType === "text/mdx" ||
    normalizedType === "application/mdx"
  ) {
    return "MDX";
  }
  if (normalizedType === "text/markdown" || normalizedKey.endsWith(".md")) {
    return "Markdown";
  }
  if (normalizedType?.startsWith("image/")) {
    return `${normalizedType.slice("image/".length).toUpperCase()} image`;
  }
  if (normalizedType?.startsWith("text/")) {
    return `${titleCaseMimeSubtype(normalizedType.slice("text/".length))} text`;
  }
  return "Object";
}

export function formatRowStatus(row: ObjectRow): string {
  const label = row.status === "error" ? "Error" : "Warning";
  return row.error?.message ? `${label}: ${row.error.message}` : label;
}

function titleCaseMimeSubtype(value: string): string {
  return value
    .split(/[.+-]/u)
    .filter(Boolean)
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}
