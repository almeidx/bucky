import { describe, expect, it } from "vitest";
import { setDialog } from "../../state/dialogStore.js";
import { buildCoreChromeActionsOptions } from "./appControllerCoreChromeActionInputs.js";
import { coreOptions } from "./appControllerCoreActionInputsTestHelpers.js";

describe("app controller core chrome action input builder", () => {
  it("projects chrome action inputs from the core controller options", () => {
    const options = coreOptions();
    const rootOptions: Parameters<typeof buildCoreChromeActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      refs: options.refs,
      store: options.store,
    };

    const input = buildCoreChromeActionsOptions(rootOptions);

    expect(Object.keys(input)).toEqual([
      "api",
      "browserRequests",
      "refs",
      "setters",
      "snapshotActions",
    ]);
    expect(Object.keys(input.setters)).toEqual([
      "setBucketListNotice",
      "setBuckets",
      "setDialog",
      "setObjectPage",
    ]);
    expect(Object.keys(input.snapshotActions)).toEqual([
      "applyLayoutState",
      "applyRowSoftCeilingSnapshot",
      "applyVerboseLoggingSnapshot",
      "latestActiveTab",
    ]);
    expect(input.api).toBe(options.api);
    expect(Object.keys(input.browserRequests)).toEqual(["bucketList"]);
    expect(input.browserRequests.bucketList).toBe(options.browserRequests.bucketList);
    expect(input.refs).toEqual({ tableRef: options.refs.tableRef });
    expect(input.setters.setBucketListNotice).toBe(options.store.setBucketListNotice);
    expect(input.setters.setBuckets).toBe(options.store.setBuckets);
    expect(input.setters.setDialog).toBe(setDialog);
    expect(input.setters.setObjectPage).toBe(options.store.setObjectPage);
    expect(input.snapshotActions.applyLayoutState).toBe(options.store.applyLayoutState);
    expect(input.snapshotActions.applyRowSoftCeilingSnapshot).toBe(
      options.store.applyRowSoftCeilingSnapshot,
    );
    expect(input.snapshotActions.applyVerboseLoggingSnapshot).toBe(
      options.store.applyVerboseLoggingSnapshot,
    );
    expect(input.snapshotActions.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(input).not.toHaveProperty("state");
  });

  it("keeps chrome inputs independent from controller state", () => {
    const options = coreOptions();
    const rootOptions: Parameters<typeof buildCoreChromeActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      refs: options.refs,
      store: options.store,
    };

    expect(buildCoreChromeActionsOptions(rootOptions)).not.toHaveProperty("state");
  });
});
