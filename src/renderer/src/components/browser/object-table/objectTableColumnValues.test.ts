import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import {
  objectTableColumnAccessorValue,
  objectTableColumnDisplayValue,
} from "./objectTableColumnValues.js";

describe("objectTableColumnValues", () => {
  it("centralizes rendered cell values for object rows", () => {
    const row = objectRow({
      contentType: "application/json",
      lastModified: "2026-06-21T13:45:09.000Z",
      size: 2048,
    });

    expect(objectTableColumnDisplayValue(row, "name")).toBe("manifest.json");
    expect(objectTableColumnDisplayValue(row, "type")).toBe("JSON file");
    expect(objectTableColumnDisplayValue(row, "size")).toBe("2.00 KiB");
    expect(objectTableColumnDisplayValue(row, "lastModified")).toBe("2026-06-21 13:45:09");
  });

  it("keeps TanStack sorting accessors primitive and unformatted where needed", () => {
    const row = objectRow({
      contentType: "application/json",
      lastModified: "2026-06-21T13:45:09.000Z",
      size: 2048,
    });

    expect(objectTableColumnAccessorValue(row, "name")).toBe("manifest.json");
    expect(objectTableColumnAccessorValue(row, "type")).toBe("JSON file");
    expect(objectTableColumnAccessorValue(row, "size")).toBe(2048);
    expect(objectTableColumnAccessorValue(row, "lastModified")).toBe("2026-06-21T13:45:09.000Z");
  });
});

function objectRow(patch: Partial<ObjectRow> = {}): ObjectRow {
  return {
    displayName: "manifest.json",
    id: "object:reports/manifest.json",
    key: "reports/manifest.json",
    type: "object",
    ...patch,
  };
}
