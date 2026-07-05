import { describe, expect, it } from "vitest";
import {
  dismissWarning,
  resetTransferActivity,
  setDismissedWarningKeys,
  setReports,
  setTransfers,
  transferActivityStore,
} from "./transferActivityStore.js";
import {
  dismissWarning as dismissWarningSource,
  resetTransferActivity as resetTransferActivitySource,
  setDismissedWarningKeys as setDismissedWarningKeysSource,
  setReports as setReportsSource,
  setTransfers as setTransfersSource,
  transferActivityStore as transferActivityStoreSource,
} from "./transferActivityStoreCore.js";
import {
  useDismissedWarningKeys,
  useTransferActivityState,
  useTransferReports,
  useTransfers,
} from "./transferActivitySelectors.js";
import {
  useDismissedWarningKeys as useDismissedWarningKeysBarrel,
  useTransferActivityState as useTransferActivityStateBarrel,
  useTransferReports as useTransferReportsBarrel,
  useTransfers as useTransfersBarrel,
} from "./transferActivityStore.js";

describe("transferActivityStore barrel", () => {
  it("keeps core action exports stable", () => {
    expect(transferActivityStore).toBe(transferActivityStoreSource);
    expect(dismissWarning).toBe(dismissWarningSource);
    expect(resetTransferActivity).toBe(resetTransferActivitySource);
    expect(setDismissedWarningKeys).toBe(setDismissedWarningKeysSource);
    expect(setReports).toBe(setReportsSource);
    expect(setTransfers).toBe(setTransfersSource);
  });

  it("keeps selector exports stable", () => {
    expect(useTransferActivityStateBarrel).toBe(useTransferActivityState);
    expect(useDismissedWarningKeysBarrel).toBe(useDismissedWarningKeys);
    expect(useTransferReportsBarrel).toBe(useTransferReports);
    expect(useTransfersBarrel).toBe(useTransfers);
  });
});
