/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OperationReportDetails } from "./OperationReportDetails.js";
import type { OperationReportDetailModel } from "./transferDrawerOperationReportItemModel.js";

describe("OperationReportDetails", () => {
  it("renders operation detail rows with optional hints", () => {
    render(<OperationReportDetails details={details()} />);

    expect(screen.getByText("old/source.txt -> new/source.txt")).toBeInTheDocument();
    expect(
      screen.getByText("Failed · Copied destination, but original delete failed."),
    ).toBeInTheDocument();
    expect(screen.getByText("Check delete permissions.")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByText("Succeeded · Downloaded.")).toBeInTheDocument();
    expect(screen.getByRole("list")).toHaveAttribute("data-slot", "item-group");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getAllByRole("listitem")[0]).toHaveAttribute("data-slot", "item");
  });
});

function details(): OperationReportDetailModel[] {
  return [
    {
      hint: "Check delete permissions.",
      key: "operation-1:old/source.txt:new/source.txt",
      statusLabel: "Failed",
      statusLine: "Failed · Copied destination, but original delete failed.",
      statusVariant: "destructive",
      targetLabel: "old/source.txt -> new/source.txt",
    },
    {
      key: "operation-1:manifest.json:",
      statusLabel: "Succeeded",
      statusLine: "Succeeded · Downloaded.",
      statusVariant: "default",
      targetLabel: "manifest.json",
    },
  ];
}
