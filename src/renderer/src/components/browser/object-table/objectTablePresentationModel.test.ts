import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import {
  objectTableColumnAccessorValue,
  objectTableColumnDisplayValue,
} from "./objectTableColumnValues.js";
import {
  buildObjectTableRowPresentationModel,
  objectRowElementId,
} from "./objectTableRowPresentationModel.js";
import { buildObjectTableSortHeaderModel } from "./objectTableSortHeaderModel.js";

describe("objectTablePresentationModel", () => {
  it("builds object row presentation labels and status state", () => {
    expect(
      buildObjectTableRowPresentationModel(
        objectRow({
          contentType: "application/json",
          error: {
            category: "access-denied",
            hint: "Check credentials.",
            message: "Access denied.",
            title: "Access denied",
          },
          lastModified: "2026-06-21T13:45:09.000Z",
          size: 2048,
          status: "error",
        }),
        3,
      ),
    ).toEqual({
      ariaRowIndex: 5,
      elementId: objectRowElementId("object:reports/manifest.json"),
      iconKind: "file",
      status: { label: "Error: Access denied.", variant: "destructive" },
    });
  });

  it("uses folder icons and hides normal row status", () => {
    expect(
      buildObjectTableRowPresentationModel(
        objectRow({
          displayName: "logs/",
          id: "prefix:logs/",
          key: "logs/",
          status: "normal",
          type: "prefix",
        }),
        0,
      ),
    ).toMatchObject({
      ariaRowIndex: 2,
      iconKind: "folder-open",
      status: undefined,
    });
    expect(
      buildObjectTableRowPresentationModel(
        objectRow({
          displayName: "folder",
          id: "folder-marker:folder/",
          key: "folder/",
          type: "folder-marker",
        }),
        0,
      ).iconKind,
    ).toBe("folder");
    expect(
      buildObjectTableRowPresentationModel(
        objectRow({
          status: "warning",
        }),
        0,
      ).status,
    ).toEqual({
      label: "Warning",
      variant: "secondary",
    });
  });

  it("builds inactive and active sort header presentation state", () => {
    expect(buildObjectTableSortHeaderModel("name", 1, undefined)).toEqual({
      ariaLabel: "Sort by name",
      ariaSort: undefined,
      buttonVariant: "ghost",
      column: "name",
      columnIndex: 1,
      description: "Not currently sorted by name. Activating sorts ascending.",
      icon: ChevronsUpDown,
      label: "Name",
    });
    expect(
      buildObjectTableSortHeaderModel("size", 3, { column: "size", direction: "asc" }),
    ).toMatchObject({
      ariaSort: "ascending",
      buttonVariant: "secondary",
      description: "Currently sorted by size, ascending. Activating reverses to descending.",
      icon: ArrowUp,
    });
    expect(
      buildObjectTableSortHeaderModel("lastModified", 4, {
        column: "lastModified",
        direction: "desc",
      }),
    ).toMatchObject({
      ariaLabel: "Sort by last modified",
      ariaSort: "descending",
      buttonVariant: "secondary",
      description:
        "Currently sorted by last modified, descending. Activating reverses to ascending.",
      icon: ArrowDown,
    });
  });
});

describe("objectTableColumnValues", () => {
  const row = objectRow({
    contentType: "application/json",
    lastModified: "2026-06-21T13:45:09.000Z",
    size: 2048,
  });

  it("centralizes rendered cell values for object rows", () => {
    expect(objectTableColumnDisplayValue(row, "name")).toBe("manifest.json");
    expect(objectTableColumnDisplayValue(row, "type")).toBe("JSON file");
    expect(objectTableColumnDisplayValue(row, "size")).toBe("2.00 KiB");
    expect(objectTableColumnDisplayValue(row, "lastModified")).toBe("2026-06-21 13:45:09");
  });

  it("keeps TanStack sorting accessors primitive and unformatted where needed", () => {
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
