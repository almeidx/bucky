/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DiagnosticsEntriesList } from "./DiagnosticsEntriesList.js";
import type { DiagnosticEntryModel } from "./diagnosticsPanelModel.js";

describe("DiagnosticsEntriesList", () => {
  afterEach(cleanup);

  it("renders diagnostic entries with detail rows and raw payloads", () => {
    render(<DiagnosticsEntriesList entries={entries()} />);

    const list = screen.getByRole("list", { name: "Diagnostic entries" });
    expect(document.querySelectorAll('[data-slot="scroll-area"]')).toHaveLength(2);
    expect(list).toHaveAttribute("data-slot", "item-group");
    expect(within(list).getByRole("listitem", { name: "list-prefix" })).toHaveAttribute(
      "data-slot",
      "item",
    );
    expect(within(list).getByText("list-prefix")).toBeInTheDocument();
    expect(within(list).getByText("The provider denied list prefix.")).toBeInTheDocument();
    expect(within(list).getByText("Endpoint")).toBeInTheDocument();
    expect(within(list).getByText("https://s3.amazonaws.com")).toBeInTheDocument();
    expect(
      within(list).getByText('{"Authorization":"[REDACTED]"}').closest('[data-slot="scroll-area"]'),
    ).toBeInTheDocument();
  });

  it("uses the shared empty state while preserving the diagnostic list landmark", () => {
    render(<DiagnosticsEntriesList entries={[]} />);

    const list = screen.getByRole("list", { name: "Diagnostic entries" });
    expect(within(list).queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText("No diagnostics yet")).toHaveAttribute("data-slot", "empty-title");
    expect(document.querySelector('[data-slot="empty"]')).toBeInTheDocument();
  });
});

function entries(): DiagnosticEntryModel[] {
  return [
    {
      details: [
        { label: "Endpoint", value: "https://s3.amazonaws.com" },
        { label: "Status", value: "403" },
      ],
      id: "diag_1",
      message: "The provider denied list prefix.",
      operation: "list-prefix",
      raw: '{"Authorization":"[REDACTED]"}',
    },
  ];
}
