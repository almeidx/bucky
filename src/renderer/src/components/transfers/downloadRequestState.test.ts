import { describe, expect, it } from "vitest";
import { downloadDialogState, downloadOptionsDialogState } from "./downloadRequestIntentState.js";
import {
  defaultDownloadStartRequest,
  initialDownloadRequestIntent,
} from "./downloadRequestIntentState.js";
import { downloadSelectionFromRows } from "./downloadRequestSelectionState.js";
import {
  type DownloadTargetCheckIntent,
  downloadStartFailedStatus,
  downloadTargetCheckFailedStatus,
  downloadTargetCheckIntent,
} from "./downloadRequestTargetRunner.js";
import {
  batchSelection,
  connectionId,
  defaultDestination,
  manifestSelection,
  objectRow,
  prefixRow,
  source,
} from "./downloadRequestStateTestHelpers.js";

describe("download request selection state", () => {
  it.each([
    { name: "empty selections", rows: [], expected: undefined },
    {
      name: "object-only selections",
      rows: [objectRow],
      expected: { keys: ["manifest.json"], prefixes: [] },
    },
    {
      name: "prefix-only selections",
      rows: [prefixRow],
      expected: { keys: [], prefixes: ["configs/"] },
    },
    {
      name: "mixed selections",
      rows: [prefixRow, objectRow],
      expected: { keys: ["manifest.json"], prefixes: ["configs/"] },
    },
  ])("splits $name into object keys and prefixes", ({ rows, expected }) => {
    expect(downloadSelectionFromRows(rows)).toEqual(expected);
  });
});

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
      pathLayout: "selection",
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
      pathLayout: "selection",
      conflictPolicy: "rename",
      rememberDefault: false,
      alwaysAsk: false,
    });
  });
});

describe("download request intent state", () => {
  it.each([
    {
      name: "no stored default exists",
      input: { defaultDestination: "" },
      expectedAlwaysAsk: false,
      expectedDestination: "",
    },
    {
      name: "the caller forces options despite a stored default",
      input: { defaultDestination, forceOptions: true },
      expectedAlwaysAsk: false,
      expectedDestination: defaultDestination,
    },
    {
      name: "preferences require always asking for the destination",
      input: { alwaysAskDownloadDirectory: true, defaultDestination },
      expectedAlwaysAsk: true,
      expectedDestination: defaultDestination,
    },
  ])("opens a dialog when $name", ({ input, expectedAlwaysAsk, expectedDestination }) => {
    expect(
      initialDownloadRequestIntent({ ...input, selection: manifestSelection, source }),
    ).toEqual({
      kind: "open-dialog",
      dialog: downloadDialogState({
        alwaysAsk: expectedAlwaysAsk,
        defaultDestination: expectedDestination,
        selection: manifestSelection,
        source,
      }),
    });
  });

  it("opens stored-default options for batch, multi-object and prefix-only selections", () => {
    const multiObjectSelection = { keys: ["manifest.json", "logs/app.log"], prefixes: [] };
    const prefixOnlySelection = { keys: [], prefixes: ["configs/"] };

    expect(
      initialDownloadRequestIntent({
        defaultDestination,
        selection: batchSelection,
        source,
      }),
    ).toEqual({
      kind: "open-dialog",
      dialog: downloadOptionsDialogState(batchSelection, source, defaultDestination),
    });
    expect(
      initialDownloadRequestIntent({
        defaultDestination,
        selection: multiObjectSelection,
        source,
      }),
    ).toEqual({
      kind: "open-dialog",
      dialog: downloadOptionsDialogState(multiObjectSelection, source, defaultDestination),
    });
    expect(
      initialDownloadRequestIntent({
        defaultDestination,
        selection: prefixOnlySelection,
        source,
      }),
    ).toEqual({
      kind: "open-dialog",
      dialog: downloadOptionsDialogState(prefixOnlySelection, source, defaultDestination),
    });
  });

  it("builds stored-default target checks and quick-start requests for one object", () => {
    const selection = { keys: ["logs/app.log"], prefixes: [] };
    const defaultDestinationWithSlash = `${defaultDestination}/`;

    expect(
      initialDownloadRequestIntent({
        defaultDestination: defaultDestinationWithSlash,
        selection,
        source,
      }),
    ).toEqual({
      kind: "check-target",
      optionsDialog: downloadOptionsDialogState(selection, source, defaultDestinationWithSlash),
      startRequest: defaultDownloadStartRequest(selection, source, defaultDestinationWithSlash),
      targetPath: "/tmp/default-downloads/app.log",
    });
    expect(defaultDownloadStartRequest(selection, source, defaultDestinationWithSlash)).toEqual({
      connectionId,
      bucket: "example-backups",
      keys: ["logs/app.log"],
      prefixes: [],
      destination: defaultDestinationWithSlash,
      destinationKind: "directory",
      pathLayout: "selection",
      conflictPolicy: "ask",
    });
  });
});

describe("download request target status state", () => {
  it.each<{ name: string; exists: boolean; expected: DownloadTargetCheckIntent }>([
    {
      name: "opens options when the stored-default target already exists",
      exists: true,
      expected: "open-dialog",
    },
    {
      name: "starts the stored-default request when the target is available",
      exists: false,
      expected: "start-default",
    },
  ])("$name", ({ exists, expected }) => {
    expect(downloadTargetCheckIntent(exists)).toBe(expected);
  });

  it("formats target-check and start failure statuses", () => {
    expect(downloadTargetCheckFailedStatus(new Error("Path probe unavailable."))).toBe(
      "Download target check failed: Path probe unavailable.",
    );
    expect(downloadStartFailedStatus(new Error("Download queue unavailable."))).toBe(
      "Download start failed: Download queue unavailable.",
    );
  });
});
