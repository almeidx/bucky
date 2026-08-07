/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { InspectorDetailsFieldList } from "./InspectorDetailsFieldList.js";

afterEach(() => {
  cleanup();
});

describe("InspectorDetailsFieldList", () => {
  it("renders scalar inspector fields as compact table rows", () => {
    const { container, getByRole } = render(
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
            id: "http",
            title: "HTTP metadata",
            fields: [{ label: "Cache control", value: "max-age=3600" }],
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
    expect(textFor(container, '[data-slot="table-head"]')).toEqual(["Bucket", "Content type"]);
    expect(textFor(container, '[data-slot="table-cell"]')).toEqual(["example-backups", "Not set"]);

    fireEvent.click(getByRole("button", { name: "HTTP metadata" }));

    expect(textFor(container, '[data-slot="table-head"]')).toEqual(["Cache control"]);
    expect(textFor(container, '[data-slot="table-cell"]')).toEqual(["max-age=3600"]);
  });

  it("keeps addresses, integrity values, and provider data in the breakable item presentation", () => {
    const { container, getByRole } = render(
      <InspectorDetailsFieldList
        sections={[
          {
            id: "address",
            title: "Object address",
            fields: [
              { label: "Raw key", value: "backups/database/manifest.json" },
              {
                label: "S3 URI",
                value: "s3://example-backups/backups/database/manifest.json",
              },
            ],
          },
          {
            id: "integrity",
            title: "Integrity",
            fields: [{ label: "Checksums", value: "SHA256=abc123" }],
          },
          {
            id: "provider",
            title: "Provider data",
            fields: [
              { label: "User metadata", value: "owner=ops" },
              { label: "Tags", value: "environment=production" },
            ],
          },
        ]}
      />,
    );

    fireEvent.click(getByRole("button", { name: "Object address" }));

    expect(container.querySelector('[data-slot="table"]')).not.toBeInTheDocument();
    expect(textFor(container, '[data-slot="item-description"]')).toEqual(["Raw key", "S3 URI"]);

    fireEvent.click(getByRole("button", { name: "Integrity" }));

    expect(container.querySelector('[data-slot="table"]')).not.toBeInTheDocument();
    expect(textFor(container, '[data-slot="item-description"]')).toEqual(["Checksums"]);

    fireEvent.click(getByRole("button", { name: "Provider data" }));

    expect(container.querySelector('[data-slot="table"]')).not.toBeInTheDocument();
    expect(textFor(container, '[data-slot="item-title"]')).toEqual([
      "owner=ops",
      "environment=production",
    ]);
    expect(textFor(container, '[data-slot="item-description"]')).toEqual(["User metadata", "Tags"]);
  });
});

function textFor(container: HTMLElement, selector: string): string[] {
  return [...container.querySelectorAll(selector)].map((element) => element.textContent ?? "");
}
