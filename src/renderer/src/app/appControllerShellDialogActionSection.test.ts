import { describe, expect, it } from "vitest";
import { buildShellDialogActions } from "./appControllerShellDialogActionSection.js";
import { createShellActionsInputHarness } from "./appControllerShellActionsTestHelpers.js";

describe("appControllerShellDialogActionSection", () => {
  it("maps dialog action props from their owning action groups", () => {
    const { input, refs } = createShellActionsInputHarness();

    const actions = buildShellDialogActions(input);

    expect(actions.saveConnection).toBe(refs.saveConnection);
    expect(actions.confirmDelete).toBe(refs.confirmDelete);
    expect(actions.confirmRename).toBe(refs.confirmRename);
    expect(actions.confirmTags).toBe(refs.confirmTags);
    expect(actions.confirmMetadata).toBe(refs.confirmMetadata);
    expect(actions.confirmPresign).toBe(refs.confirmPresign);
    expect(actions.copyText).toBe(refs.copyText);
    expect(actions.chooseDownloadFileDestination).toBe(refs.chooseDownloadFileDestination);
    expect(actions.chooseDownloadDestination).toBe(refs.chooseDownloadDestination);
    expect(actions.confirmDownload).toBe(refs.confirmDownload);
    expect(actions.confirmUpload).toBe(refs.confirmUpload);
    expect(actions.confirmLoadAll).toBe(refs.confirmLoadAll);
    expect(actions.confirmRowSoftCeiling).toBe(refs.confirmRowSoftCeiling);
    expect(actions.confirmRegionAdoption).toBe(refs.confirmRegionAdoption);
    expect(actions.confirmRemoveConnection).toBe(refs.confirmRemoveConnection);
    expect(actions.confirmDeleteBucket).toBe(refs.confirmDeleteBucket);
    expect(actions.importCandidate).toBe(refs.importCandidate);
    expect(actions.loadImportCandidates).toBe(refs.loadImportCandidates);
    expect(actions.saveManualBucket).toBe(refs.saveManualBucket);
    expect(actions.testConnection).toBe(refs.testConnectionFromEditor);
  });
});
