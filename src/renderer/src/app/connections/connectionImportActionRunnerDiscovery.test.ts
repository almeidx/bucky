import { describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../shared/types.js";
import {
  awsCandidate,
  createHarness,
  httpCandidate,
  type ImportCandidates,
} from "./connectionImportActionRunnerTestHelpers.js";
import { objectPage } from "./connectionImportActionRunnerTestFixtures.js";

describe("connectionImportActionRunner discovery", () => {
  it("loads import candidates into the connection dialog", async () => {
    const harness = createHarness({
      api: {
        importCandidates: vi.fn<ImportCandidates>(async () => [awsCandidate, httpCandidate]),
      },
    });

    await harness.actions.loadImportCandidates();

    expect(harness.api.importCandidates).toHaveBeenCalledTimes(1);
    expect(harness.applyConfigSnapshot).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({
      kind: "connection",
      importCandidates: [awsCandidate, httpCandidate],
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importLoading: false,
      importMode: true,
      importPlaintextCandidate: undefined,
    });
  });

  it("surfaces import discovery failures on the dialog and object page", async () => {
    const row = {
      id: "reports/",
      type: "prefix",
      key: "reports/",
      displayName: "reports/",
    } satisfies ObjectRow;
    const previousPage = {
      ...objectPage(),
      rows: [row],
      continuationToken: "next",
      isTruncated: true,
      loading: true,
      status: "Loading reports.",
      fullyLoaded: false,
    };
    const harness = createHarness({
      api: {
        importCandidates: vi.fn<ImportCandidates>(async () => {
          throw new Error("Import scan failed.");
        }),
      },
      dialog: { kind: "connection", importCandidates: [awsCandidate] },
    });
    harness.setObjectPage(previousPage);

    await harness.actions.loadImportCandidates();

    expect(harness.applyConfigSnapshot).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({
      kind: "connection",
      importCandidates: undefined,
      importError: "Import discovery failed: Import scan failed.",
      importHttpWarningCandidate: undefined,
      importLoading: false,
      importMode: true,
      importPlaintextCandidate: undefined,
      importReturnToManual: true,
      importingCandidateId: undefined,
    });
    expect(harness.page).toEqual({
      ...previousPage,
      status: "Import discovery failed: Import scan failed.",
    });
  });
});
