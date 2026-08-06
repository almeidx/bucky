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
import { registerBrowserIpc } from "./ipcBrowserHandlers.js";
import { registerConnectionIpc } from "./ipcConnectionHandlers.js";
import { registerConfigIpc } from "./ipcConfigHandlers.js";
import { registerOperationIpc } from "./ipcOperationHandlers.js";
import { registerPlatformIpc } from "./ipcPlatformHandlers.js";
import { registerStateIpc } from "./ipcStateHandlers.js";
import { OperationQueue } from "../operations/operationQueue.js";
import { S3Adapter } from "../s3/s3Adapter.js";
import { SecretStore } from "../security/secretStore.js";
import type { Logger } from "../logging/logger.js";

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
  registerPlatformIpc();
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
