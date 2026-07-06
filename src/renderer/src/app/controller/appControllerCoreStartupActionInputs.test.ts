import { describe, expect, it } from "vitest";
import { setDialog } from "../../state/dialogStore.js";
import { setReports, setTransfers } from "../../state/transferActivityStore.js";
import { buildCoreStartupSnapshotActionsOptions } from "./appControllerCoreStartupActionInputs.js";
import {
  appBrowserActions,
  appChromeActions,
  coreOptions,
} from "./appControllerCoreActionInputsTestHelpers.js";

describe("app controller core startup action input builder", () => {
  it("builds startup inputs from chrome and browser action groups", () => {
    const options = coreOptions();
    const chromeActions = appChromeActions();
    const browserActions = appBrowserActions();
    const rootOptions: Parameters<typeof buildCoreStartupSnapshotActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      store: options.store,
    };

    const input = buildCoreStartupSnapshotActionsOptions(
      rootOptions,
      chromeActions,
      browserActions,
    );

    expect(Object.keys(input)).toEqual([
      "api",
      "applySnapshot",
      "applyTabState",
      "isAppMounted",
      "isRowSoftCeilingReached",
      "latestActiveTab",
      "loadBuckets",
      "loadBucketsWithVisibleBucket",
      "openRowSoftCeilingDialog",
      "pageListRequests",
      "setCanceledPageList",
      "setDialog",
      "setObjectPage",
      "setReports",
      "setStartupError",
      "setTransfers",
    ]);
    expect(input.api).toBe(options.api);
    expect(input.applySnapshot).toBe(options.store.applySnapshot);
    expect(input.applyTabState).toBe(options.store.applyTabState);
    expect(input.isAppMounted).toBe(options.store.isRendererSnapshotMounted);
    expect(input.isRowSoftCeilingReached).toBe(
      chromeActions.rowSoftCeilingActions.isRowSoftCeilingReached,
    );
    expect(input.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(input.loadBuckets).toBe(chromeActions.bucketActions.loadBuckets);
    expect(input.loadBucketsWithVisibleBucket).toBe(
      chromeActions.bucketActions.loadBucketsWithVisibleBucket,
    );
    expect(input.openRowSoftCeilingDialog).toBe(
      chromeActions.rowSoftCeilingActions.openRowSoftCeilingDialog,
    );
    expect(input.pageListRequests).toBe(options.browserRequests.pageList);
    expect(input.setCanceledPageList).toBe(
      browserActions.prefixPageListActions.setCanceledPageList,
    );
    expect(input.setDialog).toBe(setDialog);
    expect(input.setObjectPage).toBe(options.store.setObjectPage);
    expect(input.setReports).toBe(setReports);
    expect(input.setStartupError).toBe(options.store.setStartupError);
    expect(input.setTransfers).toBe(setTransfers);
  });
});
