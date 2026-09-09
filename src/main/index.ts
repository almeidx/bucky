import { app, BrowserWindow, dialog, shell } from "electron";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { IpcEvents } from "../shared/types.js";
import { ConfigStore } from "./config/configStore.js";
import { Logger, warnBestEffort } from "./logging/logger.js";
import { createAppPaths, sweepTemp } from "./app/paths.js";
import { detectDesktopIntegration } from "./platform/platform.js";
import { S3Adapter } from "./s3/s3Adapter.js";
import { SecretStore } from "./security/secretStore.js";
import { StateStore } from "./storage/stateStore.js";
import { OperationReportArchive } from "./reports/operationReportArchive.js";
import { OperationQueue } from "./operations/operationQueue.js";
import { registerIpc, snapshot } from "./ipc/ipc.js";
import { discoverImportCandidates } from "./importers/importers.js";
import { PartialFileRegistry } from "./storage/partialRegistry.js";
import {
  createBeforeQuitHandler,
  createGuardedBoot,
  installSingleInstanceGuard,
} from "./app/lifecycle.js";
import { installCrashHandlers } from "./app/crashHandling.js";
import { installPermissionPolicy } from "./app/windowPermissions.js";
import { installWindowSecurity } from "./app/windowSecurity.js";
import { createMainWindowOptions } from "./app/windowOptions.js";
import { enforceMainWindowMinimumContentSize } from "./app/windowMinimumContentSize.js";
import { markE2eRendererReady } from "./app/e2eReady.js";
import { installApplicationMenu, type ApplicationMenuController } from "./app/menu.js";
import { configureAppMetadata } from "./app/appMetadata.js";
import { createCapabilityCache } from "./app/capabilityCache.js";
import { createMainCapabilities } from "./app/mainCapabilities.js";
import { installQueueBroadcast } from "./app/mainQueueBroadcast.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const e2eBackgroundMode =
  process.env.NODE_ENV === "test" &&
  process.env.BUCKY_E2E_MOCK === "1" &&
  process.env.BUCKY_E2E_BACKGROUND === "1";
if (process.platform === "darwin" && e2eBackgroundMode) {
  app.setActivationPolicy("accessory");
}
let mainWindow: BrowserWindow | undefined;
let appQueue: OperationQueue | undefined;
let cleanupTempOnQuit: (() => Promise<void>) | undefined;
let applicationMenu: ApplicationMenuController | undefined;

const guardedBoot = createGuardedBoot({
  boot,
  dialog,
  quit: () => app.quit(),
});

installSingleInstanceGuard({
  app,
  getMainWindow: () => mainWindow,
  boot: () => guardedBoot.run(),
});

function describeBootError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function boot(): Promise<void> {
  await app.whenReady();
  configureAppMetadata(app);
  const paths = await createAppPaths().catch((error: unknown) => {
    throw new Error(`Failed to prepare application directories: ${describeBootError(error)}`);
  });
  await sweepTemp(paths).catch((error: unknown) => {
    warnBestEffort(console, "Failed to sweep temp files", error);
  });
  const logger = new Logger(paths);
  installCrashHandlers({ process, logger, dialog });
  const partialRegistry = new PartialFileRegistry(paths);
  await partialRegistry.sweep().catch((error) => {
    warnBestEffort(logger, "Failed to sweep partial files", error);
  });
  const configStore = new ConfigStore(paths, logger);
  await configStore.load();
  logger.setVerbose(configStore.snapshot.verboseLogging);
  const stateStore = new StateStore(paths);
  await stateStore.load();
  const secretStore = new SecretStore(configStore);
  const s3 = new S3Adapter(configStore, secretStore, logger);
  cleanupTempOnQuit = async () => {
    s3.invalidateClientCache();
    await sweepTemp(paths);
  };
  const reportArchive = new OperationReportArchive(join(paths.stateDir, "reports"));
  const compactReports = reportArchive.compactLegacyReports(stateStore.snapshot.recentReports);
  if (compactReports.some((report, index) => report !== stateStore.snapshot.recentReports[index])) {
    await stateStore.setRecentReports(compactReports);
  }
  reportArchive.prune(new Set(stateStore.snapshot.recentReports.map((report) => report.id)));
  const queue = new OperationQueue(s3, logger, partialRegistry, reportArchive, paths.tempDir);
  appQueue = queue;
  const capabilityCache = createCapabilityCache(
    createMainCapabilities({
      discoverImportCandidates,
      isKeyringAvailable: () => secretStore.isSecureStorageAvailable(),
      detectDesktopIntegration,
    }),
  );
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
    capabilities: capabilityCache.get,
    getMainWindow: () => mainWindow,
    refreshCapabilities: capabilityCache.refresh,
    broadcast,
  };
  registerIpc(context);
  void capabilityCache.get().catch((error) => {
    warnBestEffort(logger, "Capability probe failed", error);
  });
  applicationMenu?.dispose();
  applicationMenu = installApplicationMenu(() => mainWindow);
  installQueueBroadcast({
    queue,
    stateStore,
    logger,
    send,
  });
  await createAndShowMainWindow();
}

async function createAndShowMainWindow(): Promise<void> {
  applicationMenu?.reset();
  const rendererEntry = join(__dirname, "../renderer/index.html");
  const rendererUrl = process.env.VITE_DEV_SERVER_URL ?? pathToFileURL(rendererEntry).href;
  mainWindow = new BrowserWindow(
    createMainWindowOptions(join(__dirname, "../preload/index.cjs"), {
      background: e2eBackgroundMode,
    }),
  );
  if (e2eBackgroundMode && process.platform !== "darwin") {
    // Only macOS keeps rendering a window that was never shown. Elsewhere a
    // hidden window gets about one animation frame per second, which stalls
    // every Playwright actionability check.
    mainWindow.showInactive();
  }
  enforceMainWindowMinimumContentSize(mainWindow);
  installPermissionPolicy(mainWindow.webContents.session);
  if (process.env.VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(rendererUrl);
  } else {
    await mainWindow.loadFile(rendererEntry);
  }
  // Linux reports the native frame height only after the window is mapped.
  enforceMainWindowMinimumContentSize(mainWindow);
  await markE2eRendererReady({ app, window: mainWindow });
  mainWindow.on("closed", () => {
    mainWindow = undefined;
  });
}

function send<TName extends keyof IpcEvents>(channel: TName, payload: IpcEvents[TName]): void {
  mainWindow?.webContents.send(channel, structuredClone(payload));
}

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length > 0) {
    return;
  }
  void (guardedBoot.hasCompleted() ? createAndShowMainWindow() : guardedBoot.run()).catch(
    (error) => {
      dialog.showErrorBox(
        "Bucky failed to open a window",
        error instanceof Error ? error.message : String(error),
      );
      app.quit();
    },
  );
});

app.on("web-contents-created", (_event, contents) => {
  installWindowSecurity({
    webContents: contents,
    shell,
    // This must match the main-window policy because construction emits this event.
    appUrl:
      process.env.VITE_DEV_SERVER_URL ??
      pathToFileURL(join(__dirname, "../renderer/index.html")).href,
  });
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
