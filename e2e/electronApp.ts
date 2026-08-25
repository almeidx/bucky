import { _electron as electron, type ElectronApplication } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";

export interface BuckyE2eApp {
  app: ElectronApplication;
  close(): Promise<void>;
}

export async function launchBuckyE2eApp(
  envOverrides: Record<string, string> = {},
): Promise<BuckyE2eApp> {
  const tempDir = await mkdtemp(join(tmpdir(), "bucky-e2e-"));
  const env: Record<string, string> = {
    ...stringEnv(),
    BUCKY_E2E_BACKGROUND: "1",
    BUCKY_E2E_MOCK: "1",
    ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
    ELECTRON_OZONE_PLATFORM_HINT: "x11",
    GDK_BACKEND: "x11",
    NODE_ENV: "test",
    XDG_CONFIG_HOME: join(tempDir, "config"),
    XDG_RUNTIME_DIR: join(tempDir, "runtime"),
    XDG_STATE_HOME: join(tempDir, "state"),
    ...envOverrides,
  };
  delete env.WAYLAND_DISPLAY;

  const app = await electron.launch({
    args: [
      "--ozone-platform=x11",
      `--user-data-dir=${join(tempDir, "electron-user-data")}`,
      resolve("."),
    ],
    env,
  });

  return {
    app,
    async close(): Promise<void> {
      try {
        await app.close();
      } finally {
        await rm(tempDir, { recursive: true, force: true });
      }
    },
  };
}

function stringEnv(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}
