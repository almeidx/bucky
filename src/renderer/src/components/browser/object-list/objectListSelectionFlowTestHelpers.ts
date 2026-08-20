import { screen, within } from "@testing-library/react";
import { expect } from "vitest";
import { makeObjectRow } from "../../../../../shared/modelObjectRows.js";
import type { ObjectRow } from "../../../../../shared/types.js";

export function manifestTableRow(): HTMLTableRowElement {
  return objectTableRow("manifest.json");
}

export function multiSelectionObjectRows(count = 9): ObjectRow[] {
  return Array.from({ length: count }, (_item, index) =>
    makeObjectRow({
      key: `item-${index + 1}.txt`,
      prefix: "",
      type: "object",
      size: index + 1,
    }),
  );
}

export function objectTableRow(name: string): HTMLTableRowElement {
  const objectList = screen.getByLabelText("Object list");
  const row = within(objectList).getByRole("rowheader", { name }).closest("tr");
  expect(row).toBeInstanceOf(HTMLTableRowElement);
  return row as HTMLTableRowElement;
}
