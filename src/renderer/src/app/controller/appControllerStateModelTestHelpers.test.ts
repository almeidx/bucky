import { describe, expect, it } from "vitest";
import * as fixtureBarrel from "./appControllerStateModelTestFixtures.js";
import {
  activeTab as barrelActiveTab,
  bucketSummary as barrelBucketSummary,
  connectionId as barrelConnectionId,
  modelOptions,
  objectPage as barrelObjectPage,
  objectRow as barrelObjectRow,
  operationReport as barrelOperationReport,
  readyStateModelScenario,
  rendererSnapshot as barrelRendererSnapshot,
  tabId as barrelTabId,
  transferItem as barrelTransferItem,
} from "./appControllerStateModelTestHelpers.js";

describe("appControllerStateModelTestHelpers", () => {
  it("keeps the public helper barrel fixture exports stable", () => {
    expect(barrelActiveTab).toBe(fixtureBarrel.activeTab);
    expect(barrelBucketSummary).toBe(fixtureBarrel.bucketSummary);
    expect(barrelConnectionId).toBe(fixtureBarrel.connectionId);
    expect(barrelObjectPage).toBe(fixtureBarrel.objectPage);
    expect(barrelObjectRow).toBe(fixtureBarrel.objectRow);
    expect(barrelOperationReport).toBe(fixtureBarrel.operationReport);
    expect(barrelRendererSnapshot).toBe(fixtureBarrel.rendererSnapshot);
    expect(barrelTabId).toBe(fixtureBarrel.tabId);
    expect(barrelTransferItem).toBe(fixtureBarrel.transferItem);
  });

  it("builds model options with override precedence", () => {
    const snapshot = fixtureBarrel.rendererSnapshot();

    expect(modelOptions({ snapshot })).toEqual({
      snapshot,
    });
  });

  it("keeps the ready scenario references aligned", () => {
    const scenario = readyStateModelScenario();

    expect(scenario.options.snapshot).toBe(scenario.snapshot);
    expect(scenario.options.snapshot?.capabilities.importAwsReadable).toBe(true);
  });
});
