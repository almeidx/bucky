import { describe, expect, it } from "vitest";
import type { DialogState } from "../../state/dialogStore.js";
import { buildWorkspaceLoadAllOptions } from "./appBrowserWorkspaceLoadAllActionInputs.js";
import {
  activeTab,
  browserOptions,
  coreActions,
  objectPage,
} from "./appBrowserWorkspaceActionInputsTestHelpers.js";

describe("app browser workspace load-all action input builders", () => {
  it("projects load-all inputs from browser options and core actions", () => {
    const options = browserOptions();
    const core = coreActions();
    const dialog: DialogState = { kind: "none" };
    const page = objectPage();
    const tab = activeTab();

    const input = buildWorkspaceLoadAllOptions(options, core, dialog, page, tab);

    expect(input.activeTab).toBe(tab);
    expect(input.api).toBe(options.api);
    expect(input.dialog).toBe(dialog);
    expect(input.page).toBe(page);
    expect(input.loadAllRequests).toBe(options.browserRequests.loadAll);
    expect(input.isRowSoftCeilingReached).toBe(
      options.rowSoftCeilingActions.isRowSoftCeilingReached,
    );
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.openRowSoftCeilingDialog).toBe(
      options.rowSoftCeilingActions.openRowSoftCeilingDialog,
    );
    expect(input.setDialog).toBe(options.setters.setDialog);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
    expect(input.updateViewState).toBe(core.viewStateActions.updateViewState);
    expect(input.updateVisibleBucketStatus).toBe(options.bucketActions.updateVisibleBucketStatus);
  });
});
