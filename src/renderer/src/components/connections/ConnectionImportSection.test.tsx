/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ImportCandidate } from "../../../../shared/types.js";
import { ConnectionImportSection } from "./ConnectionImportSection.js";

describe("ConnectionImportSection", () => {
  it("renders the archive action until a scan starts", () => {
    render(
      <ConnectionImportSection
        importAvailable={true}
        importLoading={false}
        importUnavailableMessage=""
        onAcceptImportHttpWarning={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onAcceptImportPlaintextWarning={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onImportCandidate={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onLoadImports={vi.fn<() => Promise<void>>()}
      />,
    );

    const scanButton = screen.getByRole("button", { name: "Import connections" });
    expect(scanButton).toBeEnabled();
    expect(scanButton.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
    expect(within(scanButton).queryByRole("status", { name: "Loading" })).not.toBeInTheDocument();
  });

  it("applies in-flight scan, candidate, and HTTP warning disabled states", () => {
    const candidate = importCandidate({
      endpoint: "http://127.0.0.1:9000/private?X-Amz-Signature=RAW_IMPORT_SIGNATURE",
      requiresHttpWarning: true,
    });

    render(
      <ConnectionImportSection
        importAvailable={true}
        importCandidates={[candidate]}
        importHttpWarningCandidate={candidate}
        importLoading={true}
        importUnavailableMessage=""
        importingCandidateId={candidate.id}
        onAcceptImportHttpWarning={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onAcceptImportPlaintextWarning={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onImportCandidate={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onLoadImports={vi.fn<() => Promise<void>>()}
      />,
    );

    const scanButton = screen.getByRole("button", { name: "Scanning connections" });
    expect(scanButton).toBeDisabled();
    expect(scanButton).toHaveTextContent("Scanning");
    expect(within(scanButton).getByRole("status", { name: "Loading" })).toHaveAttribute(
      "data-slot",
      "spinner",
    );
    const candidateButton = screen.getByRole("button", { name: "Import AWS prod" });
    expect(candidateButton).toBeDisabled();
    expect(candidateButton).toHaveTextContent("Importing");
    expect(within(candidateButton).getByRole("status", { name: "Loading" })).toHaveAttribute(
      "data-slot",
      "spinner",
    );
    expect(screen.getByRole("list", { name: "Importable connections" })).toHaveAttribute(
      "data-slot",
      "item-group",
    );
    expect(screen.getByRole("button", { name: "Accept HTTP import warning" })).toBeDisabled();
  });

  it("keeps the plaintext consent retry visible and pending for its candidate", () => {
    const candidate = importCandidate();

    render(
      <ConnectionImportSection
        importAvailable={true}
        importCandidates={[candidate]}
        importLoading={false}
        importPlaintextCandidate={candidate}
        importUnavailableMessage=""
        importingCandidateId={candidate.id}
        onAcceptImportHttpWarning={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onAcceptImportPlaintextWarning={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onImportCandidate={vi.fn<(candidate: ImportCandidate) => Promise<void>>()}
        onLoadImports={vi.fn<() => Promise<void>>()}
      />,
    );

    const warning = screen.getByRole("button", { name: "Accept plaintext import warning" });
    expect(warning).toBeDisabled();
    expect(warning).toHaveTextContent("Importing");
    expect(within(warning).getByRole("status", { name: "Loading" })).toHaveAttribute(
      "data-slot",
      "spinner",
    );
  });
});

function importCandidate(patch: Partial<ImportCandidate> = {}): ImportCandidate {
  return {
    displayName: "AWS prod",
    hasSecret: true,
    id: "aws:prod",
    profileName: "prod",
    source: "aws",
    ...patch,
  };
}
