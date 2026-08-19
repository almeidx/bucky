import { describe, expect, it } from "vitest";
import { buildAppControllerStateModel } from "./appControllerStateModel.js";
import {
  modelOptions,
  readyStateModelScenario,
} from "./appControllerStateModelScenarioTestHelpers.js";

describe("appControllerStateModel", () => {
  it("uses snapshot presence as the ready marker without a shell state payload", () => {
    const { options } = readyStateModelScenario();

    const model = buildAppControllerStateModel(options);

    expect(model.ready).toBe(true);
    expect(model).not.toHaveProperty("readyModel");
  });

  it("treats an empty loaded snapshot as ready", () => {
    const model = buildAppControllerStateModel(
      modelOptions({
        snapshot: {
          config: {
            schemaVersion: 1,
            rowSoftCeiling: 250_000,
            alwaysAskDownloadDirectory: false,
            verboseLogging: false,
            connections: [],
          },
          state: {
            schemaVersion: 1,
            activeTabId: undefined,
            tabs: [],
            layout: {
              inspectorOpen: false,
              transferDrawerOpen: false,
              diagnosticsOpen: false,
            },
            recentReports: [],
          },
          capabilities: {
            keyringAvailable: true,
            importAwsReadable: false,
            importRcloneReadable: false,
            desktopIntegration: "electron-shell",
            warnings: [],
          },
          diagnostics: [],
          transfers: [],
        },
      }),
    );

    expect(model.ready).toBe(true);
    expect(model).not.toHaveProperty("actionState");
  });
});
