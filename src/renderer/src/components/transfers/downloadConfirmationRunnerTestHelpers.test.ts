import { describe, expect, expectTypeOf, it } from "vitest";
import { createHarness } from "./downloadConfirmationRunnerHarness.js";
import {
  connectionId,
  downloadDialog,
  objectPage,
  snapshotWithConfig,
} from "./downloadConfirmationRunnerTestFixtures.js";
import {
  connectionId as barrelConnectionId,
  createHarness as barrelCreateHarness,
  downloadDialog as barrelDownloadDialog,
  objectPage as barrelObjectPage,
  snapshotWithConfig as barrelSnapshotWithConfig,
  type ChooseDirectory,
  type ChooseSavePath,
  type SetDownloadPreferences,
  type StartDownload,
} from "./downloadConfirmationRunnerTestHelpers.js";
import type {
  ChooseDirectory as LeafChooseDirectory,
  ChooseSavePath as LeafChooseSavePath,
  SetDownloadPreferences as LeafSetDownloadPreferences,
  StartDownload as LeafStartDownload,
} from "./downloadConfirmationRunnerTestTypes.js";

describe("downloadConfirmationRunnerTestHelpers", () => {
  it("keeps the helper barrel exports stable", () => {
    expect(barrelConnectionId).toBe(connectionId);
    expect(barrelCreateHarness).toBe(createHarness);
    expect(barrelDownloadDialog).toBe(downloadDialog);
    expect(barrelObjectPage).toBe(objectPage);
    expect(barrelSnapshotWithConfig).toBe(snapshotWithConfig);
    expectTypeOf<ChooseDirectory>().toEqualTypeOf<LeafChooseDirectory>();
    expectTypeOf<ChooseSavePath>().toEqualTypeOf<LeafChooseSavePath>();
    expectTypeOf<SetDownloadPreferences>().toEqualTypeOf<LeafSetDownloadPreferences>();
    expectTypeOf<StartDownload>().toEqualTypeOf<LeafStartDownload>();
  });
});
