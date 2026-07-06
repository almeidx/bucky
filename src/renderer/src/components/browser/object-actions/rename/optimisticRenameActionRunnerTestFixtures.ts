import type { AppState, RendererSnapshot } from "../../../../../../shared/types.js";

export {
  appState,
  browseTab,
  destinationRow,
  headDetails,
  objectPage,
  renameDialog,
  renamePlan,
  row,
  siblingRow,
} from "./optimisticRenameStateTestHelpers.js";

export function rendererSnapshot(state: AppState): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [],
    },
    state,
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: false,
      importRcloneReadable: false,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
}
