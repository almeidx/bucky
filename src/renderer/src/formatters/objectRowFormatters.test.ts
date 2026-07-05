import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../shared/types.js";
import {
  formatObjectKindLabel,
  formatRowStatus,
  formatRowType,
  formatRowTypeForDisplay,
} from "./objectRowFormatters.js";

describe("object row formatters", () => {
  it("formats row type labels and object kind labels", () => {
    expect(formatRowType("prefix")).toBe("Prefix");
    expect(formatRowType("object")).toBe("Object");
    expect(formatRowType("folder-marker")).toBe("Folder marker");
    expect(formatRowTypeForDisplay(row({ type: "prefix" }))).toBe("Prefix");
    expect(formatRowTypeForDisplay(row({ key: "manifest.json" }))).toBe("JSON file");
  });

  it("classifies object labels from content type and key", () => {
    expect(formatObjectKindLabel("data.payload", "application/vnd.api+json")).toBe("JSON file");
    expect(formatObjectKindLabel("readme.md")).toBe("Markdown");
    expect(formatObjectKindLabel("page.mdx")).toBe("MDX");
    expect(formatObjectKindLabel("photo.bin", "image/png")).toBe("PNG image");
    expect(formatObjectKindLabel("notes.txt", "text/plain; charset=utf-8")).toBe("Plain text");
    expect(formatObjectKindLabel("archive.bin")).toBe("Object");
  });

  it("formats row warning and error statuses", () => {
    expect(formatRowStatus(row({ status: "warning" }))).toBe("Warning");
    expect(formatRowStatus(row({ status: "error", error: normalizedError() }))).toBe(
      "Error: Access denied",
    );
  });
});

function row(patch: Partial<ObjectRow> = {}): ObjectRow {
  return {
    displayName: "manifest.json",
    id: "object:manifest.json",
    key: "manifest.json",
    type: "object",
    ...patch,
  };
}

function normalizedError(): ObjectRow["error"] {
  return {
    category: "access-denied",
    hint: "Check credentials.",
    message: "Access denied",
    title: "Access denied",
  };
}
