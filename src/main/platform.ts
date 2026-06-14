import { shell, dialog } from "electron";
import * as dbus from "dbus-next";
import { access, open as openFile } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { spawn } from "node:child_process";
import { basename, dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import type { DesktopIntegrationMode } from "../shared/types.js";

const PORTAL_DESTINATION = "org.freedesktop.portal.Desktop";
const PORTAL_OBJECT_PATH = "/org/freedesktop/portal/desktop";
const PORTAL_FILE_CHOOSER_INTERFACE = "org.freedesktop.portal.FileChooser";
const PORTAL_OPEN_URI_INTERFACE = "org.freedesktop.portal.OpenURI";
const PORTAL_REQUEST_INTERFACE = "org.freedesktop.portal.Request";
const DEFAULT_PORTAL_RESPONSE_TIMEOUT_MS = 120_000;

interface PortalFileChooser extends dbus.ClientInterface {
  OpenFile(parentWindow: string, title: string, options: PortalOptions): Promise<unknown>;
  SaveFile(parentWindow: string, title: string, options: PortalOptions): Promise<unknown>;
}

type PortalOptions = Record<string, dbus.Variant>;
type PortalSelectionResult =
  | { status: "selected"; path: string }
  | { status: "canceled" }
  | { status: "unavailable" };

export async function detectDesktopIntegration(): Promise<DesktopIntegrationMode> {
  if (await portalInterfacesAvailable(PORTAL_FILE_CHOOSER_INTERFACE, PORTAL_OPEN_URI_INTERFACE)) {
    return "portal";
  }
  if (await commandExists("xdg-open")) {
    return "xdg-open";
  }
  return "electron-shell";
}

export async function revealPath(path: string): Promise<void> {
  if (await openPathWithPortal(path, { reveal: true })) {
    return;
  }
  if ((await commandExists("xdg-open")) && (await runCommand("xdg-open", [dirname(path)]))) {
    return;
  }
  shell.showItemInFolder(path);
}

export async function openPath(path: string): Promise<void> {
  if (await openPathWithPortal(path, { reveal: false })) {
    return;
  }
  if ((await commandExists("xdg-open")) && (await runCommand("xdg-open", [path]))) {
    return;
  }
  const error = await shell.openPath(path);
  if (error) {
    throw new Error(error);
  }
}

export async function localPathExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

export async function chooseDirectory(defaultPath?: string): Promise<string | undefined> {
  const portalResult = await chooseDirectoryWithPortal(defaultPath);
  if (portalResult.status === "selected") {
    return portalResult.path;
  }
  if (portalResult.status === "canceled") {
    return undefined;
  }
  const result = await dialog.showOpenDialog({
    defaultPath,
    properties: ["openDirectory", "createDirectory"],
  });
  return result.canceled ? undefined : result.filePaths[0];
}

export async function chooseSavePath(defaultPath?: string): Promise<string | undefined> {
  const portalResult = await chooseSavePathWithPortal(defaultPath);
  if (portalResult.status === "selected") {
    return portalResult.path;
  }
  if (portalResult.status === "canceled") {
    return undefined;
  }
  const result = await dialog.showSaveDialog({ defaultPath });
  return result.canceled ? undefined : result.filePath;
}

export async function chooseUploadPaths(): Promise<string[]> {
  const result = await dialog.showOpenDialog({
    properties: ["openFile", "openDirectory", "multiSelections"],
  });
  return result.canceled ? [] : result.filePaths;
}

async function commandExists(command: string): Promise<boolean> {
  const pathEnv = process.env.PATH;
  if (!pathEnv) {
    return false;
  }
  const pathDirs = pathEnv.split(":");
  for (const directory of pathDirs) {
    try {
      await access(`${directory}/${command}`, fsConstants.X_OK);
      return true;
    } catch {
      // Continue searching PATH.
    }
  }
  return new Promise((resolve) => {
    const child = spawn("sh", ["-c", `command -v ${command}`]);
    child.on("close", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

function runCommand(command: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: "ignore" });
    child.on("close", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

async function portalInterfacesAvailable(...interfaces: string[]): Promise<boolean> {
  if (!(await commandExists("gdbus"))) {
    return false;
  }
  const result = await runCommandOutput("gdbus", [
    "introspect",
    "--session",
    "--dest",
    "org.freedesktop.portal.Desktop",
    "--object-path",
    "/org/freedesktop/portal/desktop",
  ]);
  return result.ok && interfaces.every((interfaceName) => result.stdout.includes(interfaceName));
}

function runCommandOutput(
  command: string,
  args: string[],
  timeoutMs = 1500,
): Promise<{ ok: boolean; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    let settled = false;
    let stdout = "";
    const finish = (ok: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      resolve({ ok, stdout });
    };
    const timeout = setTimeout(() => {
      child.kill();
      finish(false);
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.on("close", (code) => finish(code === 0));
    child.on("error", () => {
      finish(false);
    });
  });
}

async function chooseDirectoryWithPortal(defaultPath?: string): Promise<PortalSelectionResult> {
  if (!(await portalInterfacesAvailable(PORTAL_FILE_CHOOSER_INTERFACE))) {
    return { status: "unavailable" };
  }
  try {
    return await withPortalBus(async (bus) => {
      const fileChooser = await portalFileChooser(bus);
      const handle = await fileChooser.OpenFile(
        "",
        "Choose download folder",
        portalChooserOptions({
          directory: true,
          currentFolder: defaultPath,
        }),
      );
      const response = await waitForPortalResponse(bus, handle);
      return portalSelectionFromResponse(response);
    });
  } catch {
    return { status: "unavailable" };
  }
}

async function chooseSavePathWithPortal(defaultPath?: string): Promise<PortalSelectionResult> {
  if (!(await portalInterfacesAvailable(PORTAL_FILE_CHOOSER_INTERFACE))) {
    return { status: "unavailable" };
  }
  try {
    return await withPortalBus(async (bus) => {
      const fileChooser = await portalFileChooser(bus);
      const handle = await fileChooser.SaveFile(
        "",
        "Save download",
        portalChooserOptions({
          currentFolder: defaultPath ? dirname(defaultPath) : undefined,
          currentName: defaultPath ? basename(defaultPath) : undefined,
        }),
      );
      const response = await waitForPortalResponse(bus, handle);
      return portalSelectionFromResponse(response);
    });
  } catch {
    return { status: "unavailable" };
  }
}

async function openPathWithPortal(path: string, options: { reveal: boolean }): Promise<boolean> {
  if (!(await portalInterfacesAvailable(PORTAL_OPEN_URI_INTERFACE))) {
    return false;
  }
  const handle = await openFile(path, "r").catch(() => undefined);
  if (!handle) {
    return false;
  }
  try {
    return await callPortalOpenUriWithFd(handle.fd, options.reveal ? "OpenDirectory" : "OpenFile");
  } catch {
    return false;
  } finally {
    await handle.close().catch(() => undefined);
  }
}

async function withPortalBus<T>(fn: (bus: dbus.MessageBus) => Promise<T>): Promise<T> {
  const bus = dbus.sessionBus();
  try {
    return await fn(bus);
  } finally {
    bus.disconnect();
  }
}

async function portalFileChooser(bus: dbus.MessageBus): Promise<PortalFileChooser> {
  const object = await bus.getProxyObject(PORTAL_DESTINATION, PORTAL_OBJECT_PATH);
  return object.getInterface(PORTAL_FILE_CHOOSER_INTERFACE) as PortalFileChooser;
}

function callPortalOpenUriWithFd(
  fd: number,
  method: "OpenFile" | "OpenDirectory",
): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(
      "gdbus",
      [
        "call",
        "--session",
        "--dest",
        PORTAL_DESTINATION,
        "--object-path",
        PORTAL_OBJECT_PATH,
        "--method",
        `${PORTAL_OPEN_URI_INTERFACE}.${method}`,
        "",
        "3",
        portalOptionsVariantText(portalRequestOptions()),
      ],
      { stdio: ["ignore", "ignore", "ignore", fd] },
    );
    child.on("close", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

function portalChooserOptions(input: {
  directory?: boolean;
  currentFolder?: string;
  currentName?: string;
}): PortalOptions {
  const options = portalRequestOptions();
  options.modal = new dbus.Variant("b", true);
  if (input.directory) {
    options.directory = new dbus.Variant("b", true);
  }
  if (input.currentFolder) {
    options.current_folder = new dbus.Variant("ay", Buffer.from(`${input.currentFolder}\0`));
  }
  if (input.currentName) {
    options.current_name = new dbus.Variant("s", input.currentName);
  }
  return options;
}

function portalRequestOptions(): PortalOptions {
  return {
    handle_token: new dbus.Variant("s", portalHandleToken()),
  };
}

function portalOptionsVariantText(options: PortalOptions): string {
  const entries = Object.entries(options).map(
    ([key, variant]) => `'${key}': ${portalVariantText(variant)}`,
  );
  return `{${entries.join(", ")}}`;
}

function portalVariantText(variant: dbus.Variant): string {
  if (variant.signature === "s") {
    return `<${gvariantString(variant.value)}>`;
  }
  if (variant.signature === "b") {
    return `<${variant.value ? "true" : "false"}>`;
  }
  throw new Error(`Unsupported portal option variant: ${variant.signature}`);
}

function gvariantString(value: unknown): string {
  const text = typeof value === "string" ? value : String(value);
  return `'${text.replace(/\\/gu, "\\\\").replace(/'/gu, "\\'")}'`;
}

function portalHandleToken(): string {
  return `bucky_${randomUUID().replaceAll("-", "_")}`;
}

async function waitForPortalResponse(
  bus: dbus.MessageBus,
  handle: unknown,
): Promise<{ response: number; results: Record<string, dbus.Variant> }> {
  const handlePath = portalHandlePath(handle);
  const object = await bus.getProxyObject(PORTAL_DESTINATION, handlePath);
  const request = object.getInterface(PORTAL_REQUEST_INTERFACE);
  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      clearTimeout(timeout);
      request.off("Response", onResponse);
      bus.off("error", onError);
    };
    const onResponse = (response: number, results: Record<string, dbus.Variant>): void => {
      cleanup();
      resolve({ response, results });
    };
    const onError = (error: unknown): void => {
      cleanup();
      reject(error instanceof Error ? error : new Error("Portal request failed."));
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Portal request timed out."));
    }, portalResponseTimeoutMs());
    request.once("Response", onResponse);
    bus.once("error", onError);
  });
}

function portalResponseTimeoutMs(): number {
  const value = Number(process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_PORTAL_RESPONSE_TIMEOUT_MS;
}

function portalHandlePath(handle: unknown): string {
  const path = Array.isArray(handle) ? handle[0] : handle;
  if (typeof path !== "string") {
    throw new Error("Portal did not return a request handle.");
  }
  return path;
}

function portalSelectionFromResponse(response: {
  response: number;
  results: Record<string, dbus.Variant>;
}): PortalSelectionResult {
  if (response.response !== 0) {
    return { status: "canceled" };
  }
  const uris = response.results.uris?.value;
  if (!Array.isArray(uris)) {
    return { status: "unavailable" };
  }
  const uri = uris[0];
  if (typeof uri !== "string") {
    return { status: "unavailable" };
  }
  return { status: "selected", path: fileURLToPath(uri) };
}
