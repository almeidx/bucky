import { describe, expect, it } from "vitest";
import { OBJECT_TABLE_COLUMNS } from "./objectTableColumns.js";

describe("objectTableColumns", () => {
  it("defines the TanStack table columns in the rendered grid order", () => {
    expect(
      OBJECT_TABLE_COLUMNS.map((column) => ({
        id: column.id,
        header: column.header,
        meta: column.meta?.objectTable,
      })),
    ).toEqual([
      {
        id: "name",
        header: "Name",
        meta: {
          ariaColIndex: 1,
          cellRole: "rowheader",
          colClassName: "object-table-name-column",
          label: "Name",
          sortColumn: "name",
        },
      },
      {
        id: "type",
        header: "Type",
        meta: {
          ariaColIndex: 2,
          cellRole: "cell",
          colClassName: "object-table-type-column",
          label: "Type",
          sortColumn: "type",
        },
      },
      {
        id: "size",
        header: "Size",
        meta: {
          ariaColIndex: 3,
          cellRole: "cell",
          colClassName: "object-table-size-column",
          label: "Size",
          sortColumn: "size",
        },
      },
      {
        id: "lastModified",
        header: "Last modified",
        meta: {
          ariaColIndex: 4,
          cellRole: "cell",
          colClassName: "object-table-modified-column",
          label: "Last modified",
          sortColumn: "lastModified",
        },
      },
    ]);
  });
});
