import { describe, expect, it } from "vitest";
import { downloadDialogState, downloadOptionsDialogState } from "./downloadRequestDialogState.js";
import {
  defaultDestination,
  manifestSelection,
  source,
} from "./downloadRequestStateTestHelpers.js";

describe("download request dialog state", () => {
  it("builds an ask-first dialog that can remember a missing default destination", () => {
    expect(
      downloadDialogState({
        alwaysAsk: true,
        defaultDestination: "",
        selection: manifestSelection,
        source,
      }),
    ).toEqual({
      kind: "download",
      keys: ["manifest.json"],
      prefixes: [],
      source,
      destination: "",
      destinationKind: "directory",
      conflictPolicy: "rename",
      rememberDefault: true,
      alwaysAsk: true,
    });
  });

  it("builds stored-default option dialogs without remembering the default again", () => {
    expect(downloadOptionsDialogState(manifestSelection, source, defaultDestination)).toEqual({
      kind: "download",
      keys: ["manifest.json"],
      prefixes: [],
      source,
      destination: defaultDestination,
      destinationKind: "directory",
      conflictPolicy: "rename",
      rememberDefault: false,
      alwaysAsk: false,
    });
  });
});
