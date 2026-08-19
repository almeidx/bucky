import { describe, expect, it } from "vitest";
import { isTextual, textualPreviewKind } from "./s3PreviewTextClassification.js";

describe("s3PreviewTextClassification", () => {
  it.each([
    { contentType: "text/plain", key: "report.json", kind: "json" },
    { contentType: "application/octet-stream", key: "report.csv", kind: "csv" },
    { contentType: "application/problem+json", key: "problem", kind: "json" },
    { contentType: "text/csv; charset=utf-8", key: "spreadsheet", kind: "csv" },
    { contentType: "text/plain", key: "events.log", kind: "log" },
    { contentType: "APPLICATION/X-LOG", key: "events.txt", kind: "log" },
    { contentType: "application/xml", key: "document", kind: "text" },
    { contentType: "application/typescript", key: "script", kind: "text" },
    { contentType: "application/javascript", key: "browser-code", kind: "text" },
    { contentType: "application/x-sh", key: "script", kind: "text" },
    { contentType: "application/sql", key: "query", kind: "text" },
  ])("classifies $contentType at $key as $kind", ({ contentType, key, kind }) => {
    expect(isTextual(contentType, key)).toBe(true);
    expect(textualPreviewKind(contentType, key)).toBe(kind);
  });
});
