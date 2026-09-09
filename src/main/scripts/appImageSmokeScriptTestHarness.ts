import { EventEmitter } from "node:events";
import { vi } from "vitest";

export type SmokeChild = EventEmitter & {
  exitCode?: number | null;
  signalCode?: NodeJS.Signals | null;
  kill?: ReturnType<typeof vi.fn<(signal?: string) => void>>;
  stderr?: EventEmitter;
  stdout?: EventEmitter;
};

export type SmokeTestOptions = {
  access?: (path: string, mode: number) => Promise<void>;
  hasCommand?: (command: string) => boolean;
  log?: (message: string) => void;
  mkdtemp?: (prefix: string) => Promise<string>;
  platform?: NodeJS.Platform;
  readPackageJson?: (path: string) => unknown;
  resolvePackagedPaths?: (root: string, packageMetadata: unknown) => { appImagePath: string };
  rm?: (path: string, options: { force: boolean; recursive: boolean }) => Promise<void>;
  spawn?: (
    command: string,
    args: string[],
    options: { env: Record<string, string>; stdio: string[] },
  ) => SmokeChild;
  waitForExit?: (child: SmokeChild, timeoutMs: number) => Promise<void>;
  waitForReadyMarker?: (path: string, child: SmokeChild, timeoutMs: number) => Promise<string>;
};

export type SmokeModule = {
  appImageSmokeCommand(
    appImagePath: string,
    hasXvfbRun: boolean,
    platform?: NodeJS.Platform,
    extraArgs?: string[],
  ): { args: string[]; command: string };
  appImageSmokeEnvironment(
    tempDir: string,
    readyFile: string,
    baseEnv?: Record<string, string | undefined>,
  ): Record<string, string>;
  appImageSmokeTimeout(
    name: string,
    fallback: number,
    env?: Record<string, string | undefined>,
  ): number;
  smokeTestAppImage(root?: string, options?: SmokeTestOptions): Promise<void>;
  waitForReadyMarker(path: string, child: SmokeChild, timeoutMs: number): Promise<string>;
  waitForExit(child: SmokeChild, timeoutMs: number): Promise<void>;
};

export async function loadSmokeScript(): Promise<SmokeModule> {
  return (await import(
    new URL("../../../scripts/appimage-smoke.mjs", import.meta.url).href
  )) as SmokeModule;
}

export function defaultSmokeOptions(
  child: SmokeChild,
  overrides: SmokeTestOptions = {},
): SmokeTestOptions {
  return {
    access: async () => undefined,
    hasCommand: () => false,
    log: vi.fn<(message: string) => void>(),
    mkdtemp: async () => "/tmp/bucky-smoke",
    platform: "linux",
    readPackageJson: () => ({ name: "bucky", version: "0.1.0" }),
    resolvePackagedPaths: () => ({ appImagePath: "/repo/release/Bucky.AppImage" }),
    rm: async () => undefined,
    spawn: () => child,
    waitForExit: async () => {
      child.emit("exit", 0, null);
    },
    waitForReadyMarker: async () => JSON.stringify({ title: "Bucky" }),
    ...overrides,
  };
}

export function createSmokeChild(): SmokeChild {
  const child = new EventEmitter() as SmokeChild;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = vi.fn<(signal?: string) => void>();
  return child;
}

export class StickyExitEmitter extends EventEmitter {
  override once(eventName: string | symbol, listener: (...args: unknown[]) => void): this {
    return this.on(eventName, listener);
  }

  override off(_eventName: string | symbol, _listener: (...args: unknown[]) => void): this {
    return this;
  }
}
