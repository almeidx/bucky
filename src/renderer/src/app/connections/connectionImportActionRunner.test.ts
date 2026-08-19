import { describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../../../shared/constants.js";
import type { ImportCandidate, ObjectRow } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { objectPage } from "./connectionImportActionRunnerTestFixtures.js";
import { createHarness } from "./connectionImportActionRunnerHarness.js";
import {
  awsCandidate,
  connection,
  httpCandidate,
  rendererSnapshot,
} from "./connectionImportActionRunnerTestFixtures.js";
import {
  type ImportCandidates,
  type ImportConnection,
} from "./connectionImportActionRunnerTestTypes.js";

function busyObjectPage(): ObjectPageState {
  const row = {
    id: "reports/",
    type: "prefix",
    key: "reports/",
    displayName: "reports/",
  } satisfies ObjectRow;

  return {
    ...objectPage(),
    rows: [row],
    continuationToken: "next",
    isTruncated: true,
    loading: true,
    status: "Loading reports.",
    fullyLoaded: false,
  };
}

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
    const previousPage = busyObjectPage();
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

describe("connectionImportActionRunner submissions", () => {
  it("opens an HTTP warning dialog before importing secret-bearing HTTP candidates", async () => {
    const harness = createHarness();

    await harness.actions.importCandidate(httpCandidate);

    expect(harness.api.importConnection).not.toHaveBeenCalled();
    expect(harness.applyConfigSnapshot).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.dialog).toEqual({
      kind: "connection",
      importHttpWarningCandidate: httpCandidate,
      importMode: true,
    });
  });

  it("imports accepted candidates, applies snapshots, and closes dialogs", async () => {
    const snapshot = rendererSnapshot([connection({ displayName: "Local object store" })]);
    const harness = createHarness({
      api: {
        importConnection: vi.fn<ImportConnection>(async () => snapshot),
      },
      dialog: { kind: "connection", importHttpWarningCandidate: httpCandidate },
    });

    await harness.actions.importCandidate(httpCandidate, true);

    expect(harness.api.importConnection).toHaveBeenCalledWith("rclone:local", true, false);
    expect(harness.appliedSnapshots).toEqual([snapshot]);
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("imports non-warning candidates without passing HTTP acceptance", async () => {
    const harness = createHarness();

    await harness.actions.importCandidate(awsCandidate);

    expect(harness.api.importConnection).toHaveBeenCalledWith("aws:prod", false, false);
    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("preflights plaintext consent before mutating when secure storage is unavailable", async () => {
    const harness = createHarness({
      dialog: { kind: "connection", importCandidates: [awsCandidate], importMode: true },
      keyringAvailable: false,
    });

    await harness.actions.importCandidate(awsCandidate);

    expect(harness.api.importConnection).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({
      kind: "connection",
      importCandidates: [awsCandidate],
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importMode: true,
      importPlaintextCandidate: awsCandidate,
      importingCandidateId: undefined,
    });

    await harness.actions.importCandidate(awsCandidate, false, true);

    expect(harness.api.importConnection).toHaveBeenCalledWith("aws:prod", false, true);
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("announces successful import provenance once", async () => {
    const notifyImportSuccess = vi.fn<(candidate: ImportCandidate) => void>();
    const harness = createHarness({ notifyImportSuccess });

    await harness.actions.importCandidate(awsCandidate);

    expect(notifyImportSuccess).toHaveBeenCalledOnce();
    expect(notifyImportSuccess).toHaveBeenCalledWith(awsCandidate);
  });

  it("surfaces import submission failures without clearing active candidate lists", async () => {
    const previousPage = busyObjectPage();
    const harness = createHarness({
      api: {
        importConnection: vi.fn<ImportConnection>(async () => {
          throw new Error("Import write failed.");
        }),
      },
      dialog: { kind: "connection", importCandidates: [awsCandidate] },
    });
    harness.setObjectPage(previousPage);

    await harness.actions.importCandidate(awsCandidate);

    expect(harness.api.importConnection).toHaveBeenCalledWith("aws:prod", false, false);
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.dialog).toEqual({
      kind: "connection",
      importCandidates: [awsCandidate],
      importError: "Import failed: Import write failed.",
      importHttpWarningCandidate: undefined,
      importMode: true,
      importPlaintextCandidate: undefined,
      importingCandidateId: undefined,
    });
    expect(harness.page).toEqual({
      ...previousPage,
      status: "Import failed: Import write failed.",
    });
  });

  it("surfaces accepted HTTP import failures without applying snapshots", async () => {
    const previousPage = busyObjectPage();
    const harness = createHarness({
      api: {
        importConnection: vi.fn<ImportConnection>(async () => {
          throw new Error("HTTP import failed.");
        }),
      },
      dialog: { kind: "connection", importHttpWarningCandidate: httpCandidate },
    });
    harness.setObjectPage(previousPage);

    await harness.actions.importCandidate(httpCandidate, true);

    expect(harness.api.importConnection).toHaveBeenCalledWith("rclone:local", true, false);
    expect(harness.applyConfigSnapshot).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.dialog).toEqual({
      kind: "connection",
      importError: "Import failed: HTTP import failed.",
      importHttpWarningCandidate: httpCandidate,
      importMode: true,
      importPlaintextCandidate: undefined,
      importingCandidateId: undefined,
    });
    expect(harness.page).toEqual({
      ...previousPage,
      status: "Import failed: HTTP import failed.",
    });
  });

  it("keeps the candidate for an explicit plaintext-consent retry", async () => {
    const previousPage = busyObjectPage();
    const snapshot = rendererSnapshot([connection({ displayName: "Imported" })]);
    const harness = createHarness({
      api: {
        importConnection: vi
          .fn<ImportConnection>()
          .mockRejectedValueOnce(new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR))
          .mockResolvedValueOnce(snapshot),
      },
      dialog: { kind: "connection", importCandidates: [httpCandidate] },
    });
    harness.setObjectPage(previousPage);

    await harness.actions.importCandidate(httpCandidate, true);

    expect(harness.dialog).toEqual({
      kind: "connection",
      importCandidates: [httpCandidate],
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importMode: true,
      importPlaintextCandidate: httpCandidate,
      importingCandidateId: undefined,
    });
    expect(harness.page).toBe(previousPage);

    await harness.actions.importCandidate(httpCandidate, true, true);

    expect(harness.api.importConnection).toHaveBeenLastCalledWith("rclone:local", true, true);
    expect(harness.appliedSnapshots).toEqual([snapshot]);
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("keeps the plaintext retry affordance after a same-candidate generic failure", async () => {
    const harness = createHarness({
      api: {
        importConnection: vi.fn<ImportConnection>(async () => {
          throw new Error("Import write failed.");
        }),
      },
      dialog: {
        kind: "connection",
        importPlaintextCandidate: httpCandidate,
      },
    });

    await harness.actions.importCandidate(httpCandidate, true, true);

    expect(harness.api.importConnection).toHaveBeenCalledWith("rclone:local", true, true);
    expect(harness.dialog).toEqual({
      kind: "connection",
      importError: "Import failed: Import write failed.",
      importHttpWarningCandidate: undefined,
      importMode: true,
      importPlaintextCandidate: httpCandidate,
      importingCandidateId: undefined,
    });
  });
});
