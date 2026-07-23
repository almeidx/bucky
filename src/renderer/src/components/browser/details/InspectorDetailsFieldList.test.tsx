/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { InspectorDetailsFieldList } from "./InspectorDetailsFieldList.js";

afterEach(() => {
  cleanup();
});

describe("InspectorDetailsFieldList", () => {
  it("renders inspector fields as ordered description pairs", () => {
    const { container } = render(
      <InspectorDetailsFieldList
        fields={[
          { label: "Bucket", value: "example-backups" },
          { label: "Content type", value: "" },
          { label: "User metadata", value: "owner=ops" },
        ]}
      />,
    );

    expect(textFor(container, '[data-slot="item-title"]')).toEqual([
      "Bucket",
      "Content type",
      "User metadata",
    ]);
    expect(textFor(container, '[data-slot="item-description"]')).toEqual([
      "example-backups",
      "",
      "owner=ops",
    ]);
  });
});

function textFor(container: HTMLElement, selector: string): string[] {
  return [...container.querySelectorAll(selector)].map((element) => element.textContent ?? "");
}
