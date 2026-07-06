import type { PreviewResult } from "../../shared/types.js";

export function isTextual(contentType: string | undefined, key: string): boolean {
  const lowerType = contentType?.toLowerCase() ?? "";
  if (lowerType.startsWith("text/")) {
    return true;
  }
  if (
    /(json|xml|csv|yaml|toml|log|javascript|typescript|shell|x-sh|sql|properties)/u.test(lowerType)
  ) {
    return true;
  }
  if (/\.(txt|json|csv|log|mdx?|xml|ya?ml|toml|ini|cfg|conf|properties|env|sh|sql)$/iu.test(key)) {
    return true;
  }
  const lowerBasename = key.slice(key.lastIndexOf("/") + 1).toLowerCase();
  return COMMON_TEXT_BASENAMES.has(lowerBasename);
}

export function textualPreviewKind(
  contentType: string | undefined,
  key: string,
): Extract<PreviewResult["kind"], "text" | "json" | "csv" | "log"> {
  const lowerType = contentType?.toLowerCase() ?? "";
  const lowerKey = key.toLowerCase();
  if (lowerType.includes("json") || lowerKey.endsWith(".json")) {
    return "json";
  }
  if (lowerType.includes("csv") || lowerKey.endsWith(".csv")) {
    return "csv";
  }
  if (lowerType.includes("log") || lowerKey.endsWith(".log")) {
    return "log";
  }
  return "text";
}

const COMMON_TEXT_BASENAMES = new Set([
  ".dockerignore",
  ".editorconfig",
  ".env",
  ".eslintignore",
  ".eslintrc",
  ".gitattributes",
  ".gitignore",
  ".npmignore",
  ".npmrc",
  ".prettierrc",
  ".yarnrc",
  "changelog",
  "containerfile",
  "copying",
  "dockerfile",
  "license",
  "licence",
  "makefile",
  "notice",
  "readme",
]);
