import { describe, expect, it } from "vitest";
import { downloadOptionsDialogState } from "./downloadRequestDialogState.js";
import {
  defaultDownloadStartRequest,
  initialDownloadRequestIntent,
} from "./downloadRequestIntentState.js";
import {
  batchSelection,
  connectionId,
  defaultDestination,
  source,
} from "./downloadRequestStateTestHelpers.js";

describe("download request stored-default intent state", () => {
  it("opens stored-default options for batch downloads before probing targets", () => {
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
  });

  it("opens stored-default options for multi-object and prefix-only selections", () => {
    const multiObjectSelection = { keys: ["manifest.json", "logs/app.log"], prefixes: [] };
    const prefixOnlySelection = { keys: [], prefixes: ["configs/"] };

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
      targetPath: "/tmp/default-downloads/logs/app.log",
    });
    expect(defaultDownloadStartRequest(selection, source, defaultDestinationWithSlash)).toEqual({
      connectionId,
      bucket: "example-backups",
      keys: ["logs/app.log"],
      prefixes: [],
      destination: defaultDestinationWithSlash,
      destinationKind: "directory",
      conflictPolicy: "ask",
    });
  });
});
