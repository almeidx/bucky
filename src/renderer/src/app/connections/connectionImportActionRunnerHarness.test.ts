import { describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../shared/types.js";
import { createHarness } from "./connectionImportActionRunnerHarness.js";
import {
  awsCandidate,
  connection,
  httpCandidate,
  objectPage,
  rendererSnapshot,
} from "./connectionImportActionRunnerTestFixtures.js";
import type {
  ImportCandidates,
  ImportConnection,
} from "./connectionImportActionRunnerTestTypes.js";

describe("connectionImportActionRunnerHarness", () => {
  it("keeps harness shape and default state stable", () => {
    const harness = createHarness();

    expect(Object.keys(harness).sort()).toEqual([
      "actions",
      "api",
      "appliedSnapshots",
      "applyConfigSnapshot",
      "dialog",
      "latestSnapshot",
      "page",
      "setDialog",
      "setObjectPage",
    ]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page).toEqual(objectPage());
  });

  it("loads default import candidates into the dialog", async () => {
    const harness = createHarness();

    await harness.actions.loadImportCandidates();

    expect(harness.api.importCandidates).toHaveBeenCalledOnce();
    expect(harness.applyConfigSnapshot).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({
      kind: "connection",
      importCandidates: [awsCandidate],
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importLoading: false,
      importMode: true,
      importPlaintextCandidate: undefined,
    });
  });

  it("imports default candidates and applies the default snapshot", async () => {
    const harness = createHarness();

    await harness.actions.importCandidate(awsCandidate);

    expect(harness.api.importConnection).toHaveBeenCalledWith("aws:prod", false, false);
    expect(harness.appliedSnapshots).toEqual([rendererSnapshot([connection()])]);
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("merges partial API overrides with defaults", async () => {
    const importCandidates = vi.fn<ImportCandidates>(async () => [httpCandidate]);
    const discoveryHarness = createHarness({ api: { importCandidates } });

    await discoveryHarness.actions.loadImportCandidates();

    expect(importCandidates).toHaveBeenCalledOnce();
    expect(discoveryHarness.api.importConnection).not.toHaveBeenCalled();

    const snapshot = rendererSnapshot([connection({ displayName: "Imported" })]);
    const importConnection = vi.fn<ImportConnection>(async () => snapshot);
    const submitHarness = createHarness({ api: { importConnection } });

    await submitHarness.actions.importCandidate(awsCandidate);

    expect(submitHarness.api.importCandidates).not.toHaveBeenCalled();
    expect(importConnection).toHaveBeenCalledWith("aws:prod", false, false);
    expect(submitHarness.appliedSnapshots).toEqual([snapshot]);
    expect(submitHarness.dialog).toEqual({ kind: "none" });
  });

  it("exposes live dialog, page, and snapshot state through getters", () => {
    const harness = createHarness();
    const row = {
      id: "logs/",
      type: "prefix",
      key: "logs/",
      displayName: "logs/",
    } satisfies ObjectRow;
    const nextPage = {
      ...objectPage(),
      rows: [row],
      continuationToken: "next",
      isTruncated: true,
      loading: true,
      status: "Loading logs.",
      fullyLoaded: false,
    };
    const snapshot = rendererSnapshot([connection({ displayName: "Applied" })]);

    harness.setDialog({ kind: "connection", importCandidates: [httpCandidate] });
    harness.setObjectPage(nextPage);
    harness.applyConfigSnapshot(snapshot);

    expect(harness.dialog).toEqual({
      kind: "connection",
      importCandidates: [httpCandidate],
    });
    expect(harness.page).toBe(nextPage);
    expect(harness.appliedSnapshots).toEqual([snapshot]);

    harness.setObjectPage((current) => ({ ...current, status: "Updated." }));

    expect(harness.page).toEqual({
      ...nextPage,
      status: "Updated.",
    });
  });
});
