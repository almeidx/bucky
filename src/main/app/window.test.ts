/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import {
	createMainWindowOptions,
	installPermissionPolicy,
	installWindowSecurity,
	type NavigationEventLike,
	type PermissionSessionLike,
	type WebContentsSecurityLike,
	type WindowOpenDetailsLike,
} from "./window.js";

describe("main window options", () => {
	it("keeps the renderer context isolated with explicit Chromium security defaults", () => {
		const options = createMainWindowOptions("/opt/bucky/preload/index.cjs");

		expect(options).toEqual(
			expect.objectContaining({
				title: "Bucky",
				width: 1360,
				height: 860,
				minWidth: 960,
				minHeight: 640,
				useContentSize: true,
				backgroundColor: "#f4f7fb",
			}),
		);
		expect(options.webPreferences).toEqual(
			expect.objectContaining({
				preload: "/opt/bucky/preload/index.cjs",
				contextIsolation: true,
				nodeIntegration: false,
				sandbox: true,
				webSecurity: true,
				allowRunningInsecureContent: false,
			}),
		);
	});

	it("hides only windows explicitly created in background mode", () => {
		const foreground = createMainWindowOptions("/opt/bucky/preload/index.cjs");
		const background = createMainWindowOptions("/opt/bucky/preload/index.cjs", {
			background: true,
		});

		expect(foreground).not.toHaveProperty("show");
		expect(foreground.webPreferences).not.toHaveProperty("backgroundThrottling");
		expect(background).toHaveProperty("show", false);
		expect(background.webPreferences).toHaveProperty("backgroundThrottling", false);
	});
});

type PermissionRequestHandler = Exclude<Parameters<PermissionSessionLike["setPermissionRequestHandler"]>[0], null>;
type PermissionCheckHandler = Exclude<Parameters<PermissionSessionLike["setPermissionCheckHandler"]>[0], null>;

describe("window permissions", () => {
	it("registers both permission policy handlers", () => {
		const session = makeSession();

		installPermissionPolicy(session.session);

		expect(session.setPermissionRequestHandler).toHaveBeenCalledOnce();
		expect(session.setPermissionCheckHandler).toHaveBeenCalledOnce();
	});

	it("allows clipboard write permission requests", () => {
		const session = makeSession();
		const callback = vi.fn<(granted: boolean) => void>();
		installPermissionPolicy(session.session);

		session.requestHandler?.(undefined, "clipboard-sanitized-write", callback);

		expect(callback).toHaveBeenCalledExactlyOnceWith(true);
	});

	it("denies arbitrary permission requests", () => {
		const session = makeSession();
		const callback = vi.fn<(granted: boolean) => void>();
		installPermissionPolicy(session.session);

		session.requestHandler?.(undefined, "media", callback);

		expect(callback).toHaveBeenCalledExactlyOnceWith(false);
	});

	it("allows clipboard writes and denies other synchronous permission checks", () => {
		const session = makeSession();
		installPermissionPolicy(session.session);

		expect(session.checkHandler?.(undefined, "clipboard-sanitized-write")).toBe(true);
		expect(session.checkHandler?.(undefined, "clipboard-read")).toBe(false);
		expect(session.checkHandler?.(undefined, "media")).toBe(false);
	});
});

function makeSession() {
	let requestHandler: PermissionRequestHandler | null = null;
	let checkHandler: PermissionCheckHandler | null = null;
	const setPermissionRequestHandler = vi.fn<(handler: PermissionRequestHandler | null) => void>((handler) => {
		requestHandler = handler;
	});
	const setPermissionCheckHandler = vi.fn<(handler: PermissionCheckHandler | null) => void>((handler) => {
		checkHandler = handler;
	});

	return {
		session: { setPermissionRequestHandler, setPermissionCheckHandler },
		setPermissionRequestHandler,
		setPermissionCheckHandler,
		get requestHandler() {
			return requestHandler;
		},
		get checkHandler() {
			return checkHandler;
		},
	};
}

const PACKAGED_APP_URL = "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html";

function setupWindowSecurity(options?: { appUrl?: string; openExternalError?: Error }) {
	const webContents = makeWebContents();
	const shell = {
		openExternal: vi.fn(async () => {
			if (options?.openExternalError) {
				throw options.openExternalError;
			}
			return undefined;
		}),
	};
	installWindowSecurity({
		webContents,
		shell,
		appUrl: options?.appUrl ?? PACKAGED_APP_URL,
	});
	return { webContents, shell, event: { preventDefault: vi.fn() } };
}

describe("window security", () => {
	it("allows navigation within the dev-server origin", () => {
		const { webContents, shell, event } = setupWindowSecurity({
			appUrl: "http://127.0.0.1:5173/index.html",
		});

		webContents.navigate(event, "http://127.0.0.1:5173/assets/app.js");

		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(shell.openExternal).not.toHaveBeenCalled();
	});

	it("blocks production file navigation outside the packaged renderer", () => {
		const { webContents, shell, event } = setupWindowSecurity();

		webContents.navigate(event, "file:///home/user/.aws/credentials");

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(shell.openExternal).not.toHaveBeenCalled();
	});

	it.each([
		{
			name: "unsafe navigations and popup windows",
			navigationUrl: "javascript:alert(document.cookie)",
			popupUrl: "data:text/html,hello",
		},
		{
			name: "malformed navigation and popup URLs",
			navigationUrl: "not a valid url",
			popupUrl: "also not a valid url",
		},
		{
			name: "external URLs with embedded userinfo",
			navigationUrl: "https://user:secret@example.invalid/docs",
			popupUrl: "https://user@example.invalid/help",
		},
	])("denies $name", ({ navigationUrl, popupUrl }) => {
		const { webContents, shell, event } = setupWindowSecurity();

		webContents.navigate(event, navigationUrl);
		const popupDecision = webContents.openWindow(popupUrl);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(popupDecision).toEqual({ action: "deny" });
		expect(shell.openExternal).not.toHaveBeenCalled();
	});
});

describe("window security external handoffs", () => {
	it.each([
		{
			name: "opens safe external navigations in the OS browser while keeping the app page fixed",
			navigationUrl: "https://example.invalid/docs",
			externalUrl: "https://example.invalid/docs",
		},
		{
			name: "canonicalizes safe external URLs before handing them to the OS browser",
			navigationUrl: "\nHTTPS://Example.Invalid/docs ",
			externalUrl: "https://example.invalid/docs",
		},
	])("$name", ({ navigationUrl, externalUrl }) => {
		const { webContents, shell, event } = setupWindowSecurity();

		webContents.navigate(event, navigationUrl);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(shell.openExternal).toHaveBeenCalledWith(externalUrl);
	});

	it("denies popup windows while routing safe external URLs to the OS browser", () => {
		const { webContents, shell } = setupWindowSecurity();

		const decision = webContents.openWindow("https://example.invalid/help");

		expect(decision).toEqual({ action: "deny" });
		expect(shell.openExternal).toHaveBeenCalledWith("https://example.invalid/help");
	});

	it("swallows failed external browser handoffs after blocking app navigation", async () => {
		const { webContents, shell, event } = setupWindowSecurity({
			openExternalError: new Error("No browser handler"),
		});

		expect(() => webContents.navigate(event, "https://example.invalid/docs")).not.toThrow();
		await Promise.resolve();

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(shell.openExternal).toHaveBeenCalledWith("https://example.invalid/docs");
	});
});

function makeWebContents(): WebContentsSecurityLike & {
	navigate: (event: NavigationEventLike, url: string) => void;
	openWindow: (url: string) => { action: "allow" | "deny" };
} {
	let navigationListener: ((event: NavigationEventLike, url: string) => void) | undefined;
	let windowOpenHandler: ((details: WindowOpenDetailsLike) => { action: "allow" | "deny" }) | undefined;
	return {
		on(_event, listener): void {
			navigationListener = listener;
		},
		setWindowOpenHandler(handler): void {
			windowOpenHandler = handler;
		},
		navigate(event, url): void {
			navigationListener?.(event, url);
		},
		openWindow(url): { action: "allow" | "deny" } {
			return windowOpenHandler?.({ url }) ?? { action: "allow" };
		},
	};
}
