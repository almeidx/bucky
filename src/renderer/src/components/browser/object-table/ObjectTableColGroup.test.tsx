/* @vitest-environment happy-dom */
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableColGroup } from "./ObjectTableColGroup.js";
import { useObjectTableModel } from "./useObjectTableModel.js";

describe("ObjectTableColGroup", () => {
  it("renders column classes from TanStack Table metadata", () => {
    const { container } = render(<ObjectTableColGroupProbe />);

    expect(Array.from(container.querySelectorAll("col")).map((col) => col.className)).toEqual([
      "object-table-name-column",
      "object-table-type-column",
      "object-table-size-column",
      "object-table-modified-column",
    ]);
  });
});

function ObjectTableColGroupProbe(): ReactElement {
  const { leafColumns } = useObjectTableModel({ rows: [objectRow()] });
  return (
    <table>
      <ObjectTableColGroup leafColumns={leafColumns} />
    </table>
  );
}

function objectRow(): ObjectRow {
  return {
    id: "object:logs/app.log",
    type: "object",
    key: "logs/app.log",
    displayName: "app.log",
  };
}
