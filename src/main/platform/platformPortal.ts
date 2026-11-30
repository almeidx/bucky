import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { open as openFile } from "node:fs/promises";
import { basename, dirname, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import * as dbus from "dbus-next";
import { commandExists, runCommandOutput } from "./platformCommands.js";

const PORTAL_DESTINATION = "org.freedesktop.portal.Desktop";
const PORTAL_OBJECT_PATH = "/org/freedesktop/portal/desktop";
const PORTAL_FILE_CHOOSER_INTERFACE = "org.freedesktop.portal.FileChooser";
const PORTAL_OPEN_URI_INTERFACE = "org.freedesktop.portal.OpenURI";
const PORTAL_REQUEST_INTERFACE = "org.freedesktop.portal.Request";
const DEFAULT_PORTAL_RESPONSE_TIMEOUT_MS = 120_000;

type PortalOptions = Record<string, dbus.Variant>;

type PortalSelectionResult = { status: "selected"; path: string } | { status: "canceled" } | { status: "unavailable" };

interface PortalFileChooser extends dbus.ClientInterface {
	OpenFile: (parentWindow: string, title: string, options: PortalOptions) => Promise<unknown>;
	SaveFile: (parentWindow: string, title: string, options: PortalOptions) => Promise<unknown>;
}

async function portalInterfacesAvailable(...interfaces: string[]): Promise<boolean> {
	if (!(await commandExists("gdbus"))) {
		return false;
	}
	const result = await runCommandOutput("gdbus", [
		"introspect",
		"--session",
		"--dest",
		PORTAL_DESTINATION,
		"--object-path",
		PORTAL_OBJECT_PATH,
	]);
	return result.ok && interfaces.every((interfaceName) => result.stdout.includes(interfaceName));
}

export async function fullDesktopPortalAvailable(): Promise<boolean> {
	return portalInterfacesAvailable(PORTAL_FILE_CHOOSER_INTERFACE, PORTAL_OPEN_URI_INTERFACE);
}

export async function chooseDirectoryWithPortal(defaultPath?: string): Promise<PortalSelectionResult> {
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

export async function chooseSavePathWithPortal(defaultPath?: string): Promise<PortalSelectionResult> {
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
					currentFolder: defaultPath && isAbsolute(defaultPath) ? dirname(defaultPath) : undefined,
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

async function portalFileChooser(bus: dbus.MessageBus): Promise<PortalFileChooser> {
	const object = await bus.getProxyObject(PORTAL_DESTINATION, PORTAL_OBJECT_PATH);
	return object.getInterface(PORTAL_FILE_CHOOSER_INTERFACE) as PortalFileChooser;
}

export async function openPathWithPortal(path: string, options: { reveal: boolean }): Promise<boolean> {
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

function callPortalOpenUriWithFd(fd: number, method: "OpenFile" | "OpenDirectory"): Promise<boolean> {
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

async function withPortalBus<T>(fn: (bus: dbus.MessageBus) => Promise<T>): Promise<T> {
	const bus = dbus.sessionBus();
	try {
		return await fn(bus);
	} finally {
		bus.disconnect();
	}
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
	const entries = Object.entries(options).map(([key, variant]) => `'${key}': ${portalVariantText(variant)}`);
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
