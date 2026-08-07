/* @vitest-environment happy-dom */
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { useObjectTableModel } from "./useObjectTableModel.js";

describe("useObjectTableModel", () => {
  it("builds stable TanStack Table rows for object rendering", () => {
    let model: ReturnType<typeof useObjectTableModel> | undefined;

    render(
      <ObjectTableModelProbe
        rows={[objectRow("object:logs/app.log", "app.log")]}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(model?.tableRows.map((row) => row.original.displayName)).toEqual(["app.log"]);
    expect(model?.tableRows.map((row) => row.id)).toEqual(["object:logs/app.log"]);
    expect(
      model?.headerGroups.flatMap((headerGroup) => headerGroup.headers.map((header) => header.id)),
    ).toEqual(["name", "type", "size", "lastModified"]);
    expect(model?.leafColumns.map((column) => column.id)).toEqual([
      "name",
      "type",
      "size",
      "lastModified",
    ]);
    expect(model?.tableRows[0]?.getVisibleCells().map((cell) => cell.column.id)).toEqual([
      "name",
      "type",
      "size",
      "lastModified",
    ]);
  });
});

function ObjectTableModelProbe({
  onModel,
  rows,
}: {
  onModel(model: ReturnType<typeof useObjectTableModel>): void;
  rows: ObjectRow[];
}): ReactElement | null {
  onModel(useObjectTableModel({ rows }));
  return null;
}

function objectRow(id: string, displayName: string): ObjectRow {
  return {
    id,
    type: "object",
    key: displayName,
    displayName,
  };
}
