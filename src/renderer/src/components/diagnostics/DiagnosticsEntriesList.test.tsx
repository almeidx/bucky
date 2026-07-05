/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DiagnosticsEntriesList } from "./DiagnosticsEntriesList.js";
import type { DiagnosticEntryModel } from "./diagnosticsPanelModel.js";

describe("DiagnosticsEntriesList", () => {
  it("renders diagnostic entries with detail rows and raw payloads", () => {
    render(<DiagnosticsEntriesList entries={entries()} />);

    const list = screen.getByRole("list", { name: "Diagnostic entries" });
    expect(within(list).getByText("list-prefix")).toBeInTheDocument();
    expect(within(list).getByText("The provider denied list prefix.")).toBeInTheDocument();
    expect(within(list).getByText("Endpoint")).toBeInTheDocument();
    expect(within(list).getByText("https://s3.amazonaws.com")).toBeInTheDocument();
    expect(within(list).getByText('{"Authorization":"[REDACTED]"}')).toBeInTheDocument();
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
