/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { CapabilityStatus } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import type { CoreDelegationFixtures } from "./ipcCoreDelegationFixtureTypes.js";
import { createCoreDelegationFixtures } from "./ipcCoreDelegationFixtures.js";
import { getIpcHandler } from "./ipcTestHarness.js";

type IpcCall = (channel: string, ...args: unknown[]) => Promise<unknown>;
type CoreDelegationHarness = CoreDelegationFixtures & {
  call: IpcCall;
  context: IpcContext;
};

export async function setupCoreDelegationHarness(): Promise<CoreDelegationHarness> {
  const { registerIpc } = await import("./ipc.js");
  const mainWindow = { webContents: Symbol("main-window-web-contents") };
  const fixtures = createCoreDelegationFixtures();
  const { configStore, stateStore, secretStore, s3, queue, logger } = fixtures;
  const context = {
    configStore,
    stateStore,
    secretStore,
    s3,
    queue,
    logger,
    capabilities: vi.fn(async (): Promise<CapabilityStatus> => ({
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "electron-shell",
      warnings: [],
    })),
    refreshCapabilities: vi.fn(async (): Promise<CapabilityStatus> => ({
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "electron-shell",
      warnings: [],
    })),
    broadcast: vi.fn(async () => undefined),
    getMainWindow: () => mainWindow,
  } as unknown as IpcContext;

  registerIpc(context);
  const call: IpcCall = async (channel, ...args) =>
    getIpcHandler(channel)({ sender: mainWindow.webContents }, ...args);

  return {
    ...fixtures,
    call,
    context,
  };
}
