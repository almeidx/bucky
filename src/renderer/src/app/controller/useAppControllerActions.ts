import { useWorkspaceTopBarActions } from "../../components/chrome/useWorkspaceTopBarActions.js";
import { closeCommandPalette, setCommandPaletteQuery } from "../../state/commandPaletteStore.js";
import {
  closeBucketContextMenu,
  closeContextMenu,
  closeWorkspaceContextMenu,
} from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { dismissWarning } from "../../state/transferActivityStore.js";
import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";
import { useAppInteractionEffects } from "../effects/useAppInteractionEffects.js";
import type { AppControllerActionsOptions } from "./appControllerActionTypes.js";
import type { AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import type {
  AppControllerShellActions,
  AppControllerShellActionsInput,
} from "./appControllerShellActionTypes.js";
import { buildShellWorkspaceActions } from "./appControllerShellWorkspaceActionSection.js";
import type {
  AppControllerSurfaceActions,
  AppControllerSurfaceActionsOptions,
} from "./appControllerSurfaceActionTypes.js";
import { buildSurfaceCommandActions } from "./appControllerSurfaceInteractionCommandInputs.js";
import { buildSurfaceNavigationActions } from "./appControllerSurfaceInteractionNavigationInputs.js";
import { buildSurfaceObjectInteractionActions } from "./appControllerSurfaceInteractionObjectInputs.js";
import { buildSurfaceWorkspaceTopBarActionsOptions } from "./appControllerSurfaceTopBarActionInputs.js";
import {
  type AppControllerCoreActions,
  useAppControllerCoreActions,
} from "./useAppControllerCoreActions.js";
import {
  type AppControllerDomainActions,
  useAppControllerDomainActions,
} from "./useAppControllerDomainActions.js";

export interface AppControllerActions {
  interactionEffects: AppInteractionEffectsOptions;
  loadInitialSnapshot(): Promise<void>;
  shellActions: AppControllerShellActions;
}

export function useAppControllerActions({
  api,
  browserRequests,
  refs,
  store,
}: AppControllerActionsOptions): AppControllerActions {
  const coreActions = useAppControllerCoreActions(
    buildAppControllerCoreActionsOptions({
      api,
      browserRequests,
      refs,
      store,
    }),
  );
  const domainActions = useAppControllerDomainActions(
    buildAppControllerDomainActionsOptions(
      {
        api,
        browserRequests,
        store,
      },
      coreActions,
    ),
  );
  const surfaceActions = useAppControllerSurfaceActions(
    buildAppControllerSurfaceActionsOptions(
      { api, browserRequests, refs },
      coreActions,
      domainActions,
    ),
  );
  const { loadInitialSnapshot } = coreActions;

  return {
    interactionEffects: surfaceActions.interactionEffects,
    loadInitialSnapshot,
    shellActions: buildAppControllerShellActions(
      buildAppControllerShellActionsInput(coreActions, domainActions, surfaceActions),
    ),
  };
}

export type AppControllerRootCoreActionsOptions = Pick<
  AppControllerActionsOptions,
  "api" | "browserRequests" | "refs" | "store"
>;

export function buildAppControllerCoreActionsOptions({
  api,
  browserRequests,
  refs,
  store,
}: AppControllerRootCoreActionsOptions): AppControllerCoreActionsOptions {
  return {
    api,
    browserRequests,
    refs: { tableRef: refs.tableRef },
    store,
  };
}

export type AppControllerRootDomainActionsOptions = Pick<
  AppControllerActionsOptions,
  "api" | "browserRequests" | "store"
>;

export function buildAppControllerDomainActionsOptions(
  { api, browserRequests, store }: AppControllerRootDomainActionsOptions,
  {
    browserActions,
    chromeActions,
  }: Pick<AppControllerCoreActions, "browserActions" | "chromeActions">,
): AppControllerDomainActionsOptions {
  return {
    api,
    browserActions,
    browserRequests,
    chromeActions,
    store,
  };
}

export function buildAppControllerShellActionsInput(
  {
    browserActions,
    chromeActions,
  }: Pick<AppControllerCoreActions, "browserActions" | "chromeActions">,
  {
    bucketActions,
    clipboardActions,
    connectionActions,
    contextMenuActions,
    objectActions,
    transferActions,
  }: AppControllerDomainActions,
  { paletteActions, workspaceTopBarActions }: AppControllerSurfaceActions,
): AppControllerShellActionsInput {
  return {
    browserActions,
    bucketActions,
    chromeActions,
    clipboardActions,
    connectionActions,
    contextMenuActions,
    objectActions,
    paletteActions,
    transferActions,
    workspaceTopBarActions,
  };
}

export type AppControllerRootSurfaceActionsOptions = Pick<
  AppControllerActionsOptions,
  "api" | "browserRequests" | "refs"
>;

export function buildAppControllerSurfaceActionsOptions(
  { api, browserRequests, refs }: AppControllerRootSurfaceActionsOptions,
  {
    browserActions,
    chromeActions,
  }: Pick<AppControllerCoreActions, "browserActions" | "chromeActions">,
  {
    clipboardActions,
    connectionActions,
    objectActions,
    transferActions,
  }: Pick<
    AppControllerDomainActions,
    "clipboardActions" | "connectionActions" | "objectActions" | "transferActions"
  >,
): AppControllerSurfaceActionsOptions {
  return {
    api,
    browserActions,
    chromeActions,
    cleanupActions: browserRequests.cleanup,
    clipboardActions,
    connectionActions,
    objectActions,
    refs,
    transferActions,
  };
}

export type { AppControllerShellActions, AppControllerShellActionsInput };

export function buildAppControllerShellActions(
  input: AppControllerShellActionsInput,
): AppControllerShellActions {
  return {
    contextMenus: buildShellContextMenuActions(input),
    dialogs: buildShellDialogActions(input),
    diagnostics: buildShellDiagnosticsActions(input),
    palette: buildShellPaletteActions(input),
    preview: buildShellPreviewActions(input),
    setDialog,
    sidebar: input.connectionActions.sidebarActions,
    uploadHandlers: buildShellUploadHandlers(input),
    warnings: { onDismiss: dismissWarning },
    workspace: buildShellWorkspaceActions(input),
  };
}

function useAppControllerSurfaceActions({
  api,
  browserActions,
  chromeActions,
  cleanupActions,
  clipboardActions,
  connectionActions,
  objectActions,
  refs,
  transferActions,
}: AppControllerSurfaceActionsOptions): AppControllerSurfaceActions {
  const options = {
    api,
    browserActions,
    chromeActions,
    cleanupActions,
    clipboardActions,
    connectionActions,
    objectActions,
    refs,
    transferActions,
  };

  const workspaceTopBarActions = useWorkspaceTopBarActions(
    buildSurfaceWorkspaceTopBarActionsOptions(options),
  );

  const interactionEffects = buildSurfaceInteractionEffectsOptions(options);
  const paletteActions = useAppInteractionEffects(interactionEffects);

  return { interactionEffects, paletteActions, workspaceTopBarActions };
}

export function buildSurfaceInteractionEffectsOptions(
  options: AppControllerSurfaceActionsOptions,
): AppInteractionEffectsOptions {
  const { api, browserActions, cleanupActions, refs } = options;
  const objectInteractionActions = buildSurfaceObjectInteractionActions(options);

  return {
    api,
    cleanupActions,
    objectSelection: browserActions.objectSelection,
    refs,
    navigationActions: buildSurfaceNavigationActions(options),
    commandActions: buildSurfaceCommandActions(options),
    objectActions: objectInteractionActions,
  };
}

export function buildShellContextMenuActions({
  browserActions,
  bucketActions,
  clipboardActions,
  contextMenuActions,
  objectActions,
  transferActions,
}: AppControllerShellActionsInput): AppControllerShellActions["contextMenus"] {
  return {
    closeBucketContextMenu,
    closeContextMenu,
    closeWorkspaceContextMenu,
    calculateFolderSize: objectActions.calculateFolderSize,
    copySelection: clipboardActions.copySelection,
    copyText: clipboardActions.copyText,
    openBucketInNewTab: browserActions.sidebarNavigationActions.openBucketInNewTab,
    openCreateObjectDialog: objectActions.openCreateObjectDialog,
    openFolderInNewTab: browserActions.browserNavigationActions.openFolderInNewTab,
    openMetadataDialog: browserActions.objectDetailsActions.openMetadataDialog,
    openPresignDialog: browserActions.objectDetailsActions.openPresignDialog,
    openRenameDialog: objectActions.openRenameDialog,
    openTagsDialog: browserActions.objectDetailsActions.openTagsDialog,
    previewObject: browserActions.objectDetailsActions.previewObject,
    requestDelete: objectActions.requestDelete,
    requestDeleteBucket: bucketActions.deleteActions.requestDeleteBucket,
    requestDownload: transferActions.requestDownload,
    runBucketContextMenuAction: contextMenuActions.runBucketContextMenuAction,
    runContextMenuAction: contextMenuActions.runContextMenuAction,
    chooseBucket: browserActions.sidebarNavigationActions.chooseBucket,
  };
}

export function buildShellDialogActions({
  browserActions,
  bucketActions,
  chromeActions,
  clipboardActions,
  connectionActions,
  objectActions,
  transferActions,
}: AppControllerShellActionsInput): AppControllerShellActions["dialogs"] {
  return {
    confirmCreateObject: objectActions.confirmCreateObject,
    saveConnection: connectionActions.editorActions.saveConnection,
    confirmDelete: objectActions.confirmDelete,
    confirmRename: objectActions.confirmRename,
    confirmTags: objectActions.confirmTags,
    confirmMetadata: objectActions.confirmMetadata,
    confirmPresign: objectActions.confirmPresign,
    copyText: clipboardActions.copyText,
    chooseDownloadFileDestination: transferActions.chooseDownloadFileDestination,
    chooseDownloadDestination: transferActions.chooseDownloadDestination,
    confirmDownload: transferActions.confirmDownload,
    confirmUpload: transferActions.confirmUpload,
    confirmLoadAll: browserActions.loadAllActions.confirmLoadAll,
    confirmRowSoftCeiling: chromeActions.rowSoftCeilingActions.confirmRowSoftCeiling,
    confirmRegionAdoption: browserActions.regionAdoptionActions.confirmRegionAdoption,
    confirmRemoveConnection: connectionActions.removalActions.confirmRemoveConnection,
    confirmDeleteBucket: bucketActions.deleteActions.confirmDeleteBucket,
    importCandidate: connectionActions.importActions.importCandidate,
    loadImportCandidates: connectionActions.importActions.loadImportCandidates,
    saveManualBucket: connectionActions.manualBucketActions.saveManualBucket,
    testConnection: connectionActions.editorActions.testConnectionFromEditor,
  };
}

export function buildShellDiagnosticsActions({
  chromeActions,
}: AppControllerShellActionsInput): AppControllerShellActions["diagnostics"] {
  return {
    onSetOpen: chromeActions.layoutActions.setDiagnosticsOpen,
    onVerboseLoggingChange: chromeActions.diagnosticsActions.setVerboseLogging,
  };
}

export function buildShellPaletteActions({
  paletteActions,
}: AppControllerShellActionsInput): AppControllerShellActions["palette"] {
  return {
    setQuery: setCommandPaletteQuery,
    onClose: closeCommandPalette,
    onAction: paletteActions.runPaletteAction,
  };
}

export function buildShellPreviewActions({
  browserActions,
  transferActions,
}: AppControllerShellActionsInput): AppControllerShellActions["preview"] {
  return {
    onCancel: browserActions.objectDetailsActions.cancelPreview,
    onClose: browserActions.objectDetailsActions.closePreviewOverlay,
    requestDownload: transferActions.requestDownload,
  };
}

export function buildShellUploadHandlers({
  transferActions,
}: AppControllerShellActionsInput): AppControllerShellActions["uploadHandlers"] {
  return {
    onDragLeave: transferActions.handleUploadDragLeave,
    onDragOver: transferActions.handleUploadDragOver,
    onDrop: transferActions.handleUploadDrop,
  };
}
