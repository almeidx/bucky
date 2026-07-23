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
        sections={[
          {
            id: "overview",
            title: "Overview",
            fields: [
              { label: "Bucket", value: "example-backups" },
              { label: "Content type", value: "Not set" },
            ],
          },
          {
            id: "provider",
            title: "Provider data",
            fields: [{ label: "User metadata", value: "owner=ops" }],
          },
        ]}
      />,
    );

    expect(container.querySelector('[data-slot="accordion"]')).toBeInTheDocument();
    expect(textFor(container, '[data-slot="item-title"]')).toEqual(["example-backups", "Not set"]);
    expect(textFor(container, '[data-slot="item-description"]')).toEqual([
      "Bucket",
      "Content type",
    ]);
  });
});

function textFor(container: HTMLElement, selector: string): string[] {
  return [...container.querySelectorAll(selector)].map((element) => element.textContent ?? "");
}
