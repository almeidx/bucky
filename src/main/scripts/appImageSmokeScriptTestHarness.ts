import { EventEmitter } from "node:events";
import { vi } from "vitest";

export type SmokeChild = EventEmitter & {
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
