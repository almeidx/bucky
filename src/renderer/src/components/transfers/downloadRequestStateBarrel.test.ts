import { describe, expect, expectTypeOf, it } from "vitest";
import type {
  DownloadRequestIntent,
  DownloadSelection,
  DownloadTargetCheckIntent,
  InitialDownloadRequestIntentInput,
} from "./downloadRequestState.js";
import type {
  DownloadRequestIntent as DownloadRequestIntentSource,
  InitialDownloadRequestIntentInput as InitialDownloadRequestIntentInputSource,
} from "./downloadRequestIntentState.js";
import type { DownloadSelection as DownloadSelectionSource } from "./downloadRequestSelectionState.js";
import type { DownloadTargetCheckIntent as DownloadTargetCheckIntentSource } from "./downloadRequestTargetState.js";
import {
  defaultDownloadStartRequest,
  downloadDialogState,
  downloadOptionsDialogState,
  downloadSelectionFromRows,
  downloadStartFailedStatus,
  downloadTargetCheckFailedStatus,
  downloadTargetCheckIntent,
  initialDownloadRequestIntent,
} from "./downloadRequestState.js";
import {
  downloadDialogState as downloadDialogStateSource,
  downloadOptionsDialogState as downloadOptionsDialogStateSource,
} from "./downloadRequestDialogState.js";
import {
  defaultDownloadStartRequest as defaultDownloadStartRequestSource,
  initialDownloadRequestIntent as initialDownloadRequestIntentSource,
} from "./downloadRequestIntentState.js";
import { downloadSelectionFromRows as downloadSelectionFromRowsSource } from "./downloadRequestSelectionState.js";
import {
  downloadStartFailedStatus as downloadStartFailedStatusSource,
  downloadTargetCheckFailedStatus as downloadTargetCheckFailedStatusSource,
  downloadTargetCheckIntent as downloadTargetCheckIntentSource,
} from "./downloadRequestTargetState.js";

describe("download request state barrel", () => {
  it("re-exports download request state helpers", () => {
    expect(defaultDownloadStartRequest).toBe(defaultDownloadStartRequestSource);
    expect(downloadDialogState).toBe(downloadDialogStateSource);
    expect(downloadOptionsDialogState).toBe(downloadOptionsDialogStateSource);
    expect(downloadSelectionFromRows).toBe(downloadSelectionFromRowsSource);
    expect(downloadStartFailedStatus).toBe(downloadStartFailedStatusSource);
    expect(downloadTargetCheckFailedStatus).toBe(downloadTargetCheckFailedStatusSource);
    expect(downloadTargetCheckIntent).toBe(downloadTargetCheckIntentSource);
    expect(initialDownloadRequestIntent).toBe(initialDownloadRequestIntentSource);
  });

  it("re-exports download request state types", () => {
    expectTypeOf<DownloadSelection>().toEqualTypeOf<DownloadSelectionSource>();
    expectTypeOf<DownloadRequestIntent>().toEqualTypeOf<DownloadRequestIntentSource>();
    expectTypeOf<InitialDownloadRequestIntentInput>().toEqualTypeOf<InitialDownloadRequestIntentInputSource>();
    expectTypeOf<DownloadTargetCheckIntent>().toEqualTypeOf<DownloadTargetCheckIntentSource>();
  });
});
