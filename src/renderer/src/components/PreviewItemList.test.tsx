/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PreviewItemList } from "./PreviewItemList.js";

describe("PreviewItemList", () => {
  it("composes compact preview rows from stock item primitives", () => {
    render(
      <PreviewItemList
        aria-label="Objects to review"
        items={["logs/first.json", "logs/second.json"]}
      />,
    );

    const list = screen.getByRole("list", { name: "Objects to review" });
    expect(list).toHaveAttribute("data-slot", "item-group");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveAttribute("data-slot", "item");
    expect(within(items[0]!).getByText("logs/first.json")).toHaveAttribute(
      "data-slot",
      "item-title",
    );
  });
});
