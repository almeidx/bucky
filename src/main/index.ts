import { app, BrowserWindow, dialog, shell } from "electron";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { CapabilityStatus, IpcEvents, RendererSnapshot } from "../shared/types.js";
import { ConfigStore } from "./configStore.js";
import { Logger, warnBestEffort } from "./logger.js";
import { createAppPaths, sweepTemp } from "./paths.js";
import { detectDesktopIntegration } from "./platform.js";
import { S3Adapter } from "./s3Adapter.js";
import { SecretStore } from "./secretStore.js";
import { StateStore } from "./stateStore.js";
import { OperationQueue } from "./operationQueue.js";
import { registerIpc, snapshot } from "./ipc.js";
import { discoverImportCandidates } from "./importers.js";
import { PartialFileRegistry } from "./partialRegistry.js";
import { createBeforeQuitHandler, installSingleInstanceGuard } from "./lifecycle.js";
import { installCrashHandlers } from "./crashHandling.js";
import {
  mergeRecentReports,
  operationReportsEqual,
  reportDrawerItems,
} from "./reportPersistence.js";
import { installWindowSecurity } from "./windowSecurity.js";
import { createMainWindowOptions } from "./windowOptions.js";
import { markE2eRendererReady } from "./e2eReady.js";
import { installApplicationMenu } from "./menu.js";
import { configureAppMetadata } from "./appMetadata.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
let mainWindow: BrowserWindow | undefined;
let appQueue: OperationQueue | undefined;
let cleanupTempOnQuit: (() => Promise<void>) | undefined;

installSingleInstanceGuard({
  app,
  getMainWindow: () => mainWindow,
  boot,
});

async function boot(): Promise<void> {
  await app.whenReady();
  configureAppMetadata(app);
  const paths = await createAppPaths();
  await sweepTemp(paths);
  cleanupTempOnQuit = () => sweepTemp(paths);
  const logger = new Logger(paths);
  installCrashHandlers({ process, logger, dialog });
  const partialRegistry = new PartialFileRegistry(paths);
  await partialRegistry.sweep().catch((error) => {
    warnBestEffort(logger, "Failed to sweep partial files", error);
  });
  const configStore = new ConfigStore(paths);
  await configStore.load();
  logger.setVerbose(configStore.snapshot.verboseLogging);
  const stateStore = new StateStore(paths);
  await stateStore.load();
  const secretStore = new SecretStore(configStore);
  const s3 = new S3Adapter(configStore, secretStore, logger);
  const queue = new OperationQueue(s3, logger, partialRegistry);
  appQueue = queue;
  const capabilities = async (): Promise<CapabilityStatus> => {
    const imports = await discoverImportCandidates();
    const keyringAvailable = await secretStore.isKeyringAvailable();
    const desktopIntegration = await detectDesktopIntegration();
    return {
      keyringAvailable,
      importAwsReadable: imports.awsReadable,
      importRcloneReadable: imports.rcloneReadable,
      desktopIntegration,
      warnings: [
        ...(!keyringAvailable
          ? ["Secret Service keyring is unavailable; new secrets use disclosed plaintext fallback."]
          : []),
        ...(!imports.awsReadable ? ["AWS CLI import files are unreadable or absent."] : []),
        ...(!imports.rcloneReadable ? ["rclone import file is unreadable or absent."] : []),
      ],
    };
  };
  const broadcast = async (): Promise<void> => {
    if (!mainWindow) {
      return;
    }
    const current = await snapshot(context);
    send("config:changed", current.config);
    send("state:changed", current.state);
    send("diagnostics:changed", current.diagnostics);
  };
  const context = {
    configStore,
    stateStore,
    secretStore,
    s3,
    queue,
    logger,
    capabilities,
    broadcast,
  };
  registerIpc(context);
  installApplicationMenu(() => mainWindow);
  queue.onChange(() => {
    send("transfers:changed", queue.transfers);
    send("reports:changed", reportDrawerItems(queue.reports, stateStore.snapshot.recentReports));
    const nextRecentReports = mergeRecentReports(queue.reports, stateStore.snapshot.recentReports);
    if (operationReportsEqual(nextRecentReports, stateStore.snapshot.recentReports)) {
      return;
    }
    void stateStore
      .setRecentReports(nextRecentReports)
      .then((state) => {
        send("state:changed", state);
        send("reports:changed", reportDrawerItems(queue.reports, state.recentReports));
      })
      .catch((error) => {
        warnBestEffort(logger, "Failed to persist recent operation reports", error);
      });
  });
  const rendererEntry = join(__dirname, "../renderer/index.html");
  const rendererUrl = process.env.VITE_DEV_SERVER_URL ?? pathToFileURL(rendererEntry).href;
  mainWindow = new BrowserWindow(createMainWindowOptions(join(__dirname, "../preload/index.cjs")));
  installWindowSecurity({
    webContents: mainWindow.webContents,
    shell,
    appUrl: rendererUrl,
  });
  if (process.env.VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(rendererUrl);
  } else {
    await mainWindow.loadFile(rendererEntry);
  }
  await markE2eRendererReady({ app, window: mainWindow });
  mainWindow.on("closed", () => {
    mainWindow = undefined;
  });
}

function send<TName extends keyof IpcEvents>(channel: TName, payload: IpcEvents[TName]): void {
  mainWindow?.webContents.send(channel, structuredClone(payload));
}

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void boot();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on(
  "before-quit",
  createBeforeQuitHandler({
    getQueue: () => appQueue,
    cleanupTemp: () => cleanupTempOnQuit?.() ?? Promise.resolve(),
    quit: () => app.quit(),
  }),
);

void (async (_snapshot?: RendererSnapshot) => undefined)();
