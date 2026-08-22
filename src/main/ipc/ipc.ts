import { ipcMain } from "electron";
import type {
  AppConfig,
  AppState,
  BrowseTabState,
  CapabilityStatus,
  RendererConfig,
  RendererSnapshot,
  TabId,
} from "../../shared/types.js";
import { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "../operations/operationQueue.js";
import { S3Adapter } from "../s3/s3Adapter.js";
import { SecretStore } from "../security/secretStore.js";
import { registerBrowserIpc } from "./ipcBrowserHandlers.js";
import { registerConfigIpc } from "./ipcConfigHandlers.js";
import { registerConnectionIpc } from "./ipcConnectionHandlers.js";
import { registerOperationIpc } from "./ipcOperationHandlers.js";
import { registerPlatformIpc } from "./ipcPlatformHandlers.js";
import { normalizeRequiredBoolean } from "../normalization.js";
import { isRecord, normalizeRequiredTabId } from "./ipcStateInputPrimitives.js";
import { normalizeStateTab } from "./ipcStateTabInputs.js";

export interface IpcContext {
  configStore: ConfigStore;
  stateStore: {
    snapshot: AppState;
    updateTab(tab: BrowseTabState): Promise<AppState>;
    closeTab(tabId: TabId): Promise<AppState>;
    setLayout(layout: AppState["layout"]): Promise<AppState>;
  };
  secretStore: SecretStore;
  s3: S3Adapter;
  queue: OperationQueue;
  logger: Logger;
  capabilities(): Promise<CapabilityStatus>;
  getMainWindow(): { webContents: unknown } | undefined;
  refreshCapabilities(): Promise<CapabilityStatus>;
  broadcast(): Promise<void>;
}

export function registerIpc(context: IpcContext): void {
  ipcMain.handle("snapshot", async () => snapshot(context));
  ipcMain.handle("capabilities", async () => context.refreshCapabilities());
  registerConnectionIpc({
    configStore: context.configStore,
    secretStore: context.secretStore,
    s3: context.s3,
    broadcast: () => context.broadcast(),
    snapshot: () => snapshot(context),
  });
  registerBrowserIpc({
    s3: context.s3,
    broadcast: () => context.broadcast(),
    snapshot: () => snapshot(context),
  });
  registerOperationIpc(context);
  registerConfigIpc({
    configStore: context.configStore,
    logger: context.logger,
    broadcast: () => context.broadcast(),
    snapshot: () => snapshot(context),
  });
  registerPlatformIpc({ getMainWindow: () => context.getMainWindow() });
  registerStateIpc(context);
}

export async function snapshot(context: IpcContext): Promise<RendererSnapshot> {
  return {
    config: rendererConfig(context.configStore.snapshot),
    state: context.stateStore.snapshot,
    capabilities: await context.capabilities(),
    diagnostics: context.logger.diagnostics,
    transfers: context.queue.transfers,
  };
}

function rendererConfig(config: AppConfig): RendererConfig {
  return {
    ...config,
    connections: config.connections.map(
      ({
        plaintextSecret: _plaintextSecret,
        safeStorageSecret: _safeStorageSecret,
        ...connection
      }) => ({
        ...connection,
      }),
    ),
  };
}

export interface StateIpcHost {
  stateStore: {
    updateTab(tab: BrowseTabState): Promise<AppState>;
    closeTab(tabId: TabId): Promise<AppState>;
    setLayout(layout: AppState["layout"]): Promise<AppState>;
  };
  broadcast(): Promise<void>;
}

export function registerStateIpc(host: StateIpcHost): void {
  ipcMain.handle("state:update-tab", async (_event, tab: unknown) => {
    const state = await host.stateStore.updateTab(normalizeStateTab(tab));
    await host.broadcast();
    return state;
  });
  ipcMain.handle("state:close-tab", async (_event, tabId: unknown) => {
    const state = await host.stateStore.closeTab(normalizeRequiredTabId(tabId));
    await host.broadcast();
    return state;
  });
  ipcMain.handle("state:set-layout", async (_event, layout: unknown) => {
    const state = await host.stateStore.setLayout(normalizeStateLayout(layout));
    await host.broadcast();
    return state;
  });
}

const INVALID_STATE_LAYOUT_ERROR = "State layout input must be an object.";

export function normalizeStateLayout(input: unknown): AppState["layout"] {
  if (!isRecord(input)) {
    throw new Error(INVALID_STATE_LAYOUT_ERROR);
  }
  return {
    inspectorOpen: normalizeRequiredBoolean(input.inspectorOpen, "Inspector open state"),
    transferDrawerOpen: normalizeRequiredBoolean(
      input.transferDrawerOpen,
      "Transfer drawer open state",
    ),
    diagnosticsOpen: normalizeRequiredBoolean(input.diagnosticsOpen, "Diagnostics open state"),
  };
}
