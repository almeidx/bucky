import { describe, expect, it } from "vitest";
import type { TabId } from "../../../../shared/types.js";
import {
  bucketNewTabForSource,
  isCurrentBucketNewTabActivation,
} from "./sidebarBucketOpenNewTabState.js";
import {
  connectionId,
  source,
  sourceTabId,
  stateWith,
  tab,
} from "./sidebarBucketOpenStateTestHelpers.js";

describe("sidebar bucket open new-tab state", () => {
  it("builds new bucket tabs for the active connection source", () => {
    const nextTab = bucketNewTabForSource(source(), "logs");

    expect(nextTab).toMatchObject({
      connectionId,
      bucket: "logs",
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    });
    expect(nextTab.id).not.toBe(sourceTabId);
    expect(bucketNewTabForSource(source(), "logs").id).not.toBe(nextTab.id);
  });

  it("checks that bucket new-tab responses still match the initiating source and target", () => {
    const sourceTab = tab({ id: sourceTabId, connectionId, bucket: "example-backups" });
    const target = bucketNewTabForSource(source(), "logs");

    expect(
      isCurrentBucketNewTabActivation({
        activeTab: sourceTab,
        source: source(),
        state: stateWith([sourceTab, target], target.id),
        target,
      }),
    ).toBe(true);
    expect(
      isCurrentBucketNewTabActivation({
        activeTab: target,
        source: source(),
        state: stateWith([sourceTab, target], target.id),
        target,
      }),
    ).toBe(true);
    expect(
      isCurrentBucketNewTabActivation({
        activeTab: tab({ id: "tab-other" as TabId, connectionId, bucket: "example-backups" }),
        source: source(),
        state: stateWith([sourceTab, target], target.id),
        target,
      }),
    ).toBe(false);
    expect(
      isCurrentBucketNewTabActivation({
        activeTab: sourceTab,
        source: source(),
        state: stateWith([sourceTab, target], sourceTab.id),
        target,
      }),
    ).toBe(false);
  });
});
