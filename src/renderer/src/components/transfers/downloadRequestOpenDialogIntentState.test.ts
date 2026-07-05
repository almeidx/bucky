import { describe, expect, it } from "vitest";
import { downloadDialogState } from "./downloadRequestDialogState.js";
import { initialDownloadRequestIntent } from "./downloadRequestIntentState.js";
import {
  defaultDestination,
  manifestSelection,
  source,
} from "./downloadRequestStateTestHelpers.js";

describe("download request open-dialog intent state", () => {
  it("opens a dialog when no stored default exists", () => {
    expect(
      initialDownloadRequestIntent({
        defaultDestination: "",
        selection: manifestSelection,
        source,
      }),
    ).toEqual({
      kind: "open-dialog",
      dialog: downloadDialogState({
        alwaysAsk: false,
        defaultDestination: "",
        selection: manifestSelection,
        source,
      }),
    });
  });

  it("opens a dialog when the caller forces options despite a stored default", () => {
    expect(
      initialDownloadRequestIntent({
        defaultDestination,
        forceOptions: true,
        selection: manifestSelection,
        source,
      }),
    ).toEqual({
      kind: "open-dialog",
      dialog: downloadDialogState({
        alwaysAsk: false,
        defaultDestination,
        selection: manifestSelection,
        source,
      }),
    });
  });

  it("opens a dialog when preferences require always asking for the destination", () => {
    expect(
      initialDownloadRequestIntent({
        alwaysAskDownloadDirectory: true,
        defaultDestination,
        selection: manifestSelection,
        source,
      }),
    ).toEqual({
      kind: "open-dialog",
      dialog: downloadDialogState({
        alwaysAsk: true,
        defaultDestination,
        selection: manifestSelection,
        source,
      }),
    });
  });
});
