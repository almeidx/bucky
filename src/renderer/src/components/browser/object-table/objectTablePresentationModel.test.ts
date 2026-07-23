import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import {
  buildObjectTableRowPresentationModel,
  buildObjectTableSortHeaderModel,
  objectRowElementId,
} from "./objectTablePresentationModel.js";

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
        true,
      ),
    ).toEqual({
      ariaRowIndex: 5,
      className: "selected",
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
        false,
      ),
    ).toMatchObject({
      ariaRowIndex: 2,
      className: "",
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
        false,
      ).iconKind,
    ).toBe("folder");
    expect(
      buildObjectTableRowPresentationModel(
        objectRow({
          status: "warning",
        }),
        0,
        false,
      ).status,
    ).toEqual({
      label: "Warning",
      variant: "warning",
    });
  });

  it("builds inactive and active sort header presentation state", () => {
    expect(buildObjectTableSortHeaderModel("name", 1, undefined)).toEqual({
      ariaLabel: "Sort by name",
      ariaSort: "none",
      buttonClassName: "sort",
      column: "name",
      columnIndex: 1,
      iconClassName: "",
      label: "Name",
    });
    expect(
      buildObjectTableSortHeaderModel("size", 3, { column: "size", direction: "asc" }),
    ).toMatchObject({
      ariaSort: "ascending",
      buttonClassName: "sort active",
      iconClassName: "",
    });
    expect(
      buildObjectTableSortHeaderModel("lastModified", 4, {
        column: "lastModified",
        direction: "desc",
      }),
    ).toMatchObject({
      ariaLabel: "Sort by last modified",
      ariaSort: "descending",
      buttonClassName: "sort active",
      iconClassName: "flip",
    });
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
