import type { BrowserWindowConstructorOptions } from "electron";
import { APP_NAME } from "../../shared/constants.js";

export function createMainWindowOptions(
	preloadPath: string,
	{ background = false }: { background?: boolean } = {},
): BrowserWindowConstructorOptions {
	return {
		width: 1360,
		height: 860,
		minWidth: 960,
		minHeight: 640,
		// Makes the sizes above describe the renderer area, so Electron adds the
		// native frame and menu bar itself whenever it applies the minimum.
		useContentSize: true,
		title: APP_NAME,
		backgroundColor: "#f4f7fb",
		...(background ? { show: false } : {}),
		webPreferences: {
			preload: preloadPath,
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
			webSecurity: true,
			allowRunningInsecureContent: false,
			// A window that is never shown counts as background, and Chromium would
			// throttle its timers and animation frames.
			...(background ? { backgroundThrottling: false } : {}),
		},
	};
}

export interface PermissionSessionLike {
	setPermissionRequestHandler: (
		handler: ((webContents: unknown, permission: string, callback: (granted: boolean) => void) => void) | null,
	) => void;
	setPermissionCheckHandler: (handler: ((...args: unknown[]) => boolean) | null) => void;
}

const ALLOWED_PERMISSIONS = new Set(["clipboard-sanitized-write"]);

export function installPermissionPolicy(session: PermissionSessionLike): void {
	session.setPermissionRequestHandler((_webContents, permission, callback) => {
		callback(ALLOWED_PERMISSIONS.has(permission));
	});
	session.setPermissionCheckHandler((_webContents, permission) => ALLOWED_PERMISSIONS.has(String(permission)));
}

export interface NavigationEventLike {
	preventDefault: () => void;
}

export interface WindowOpenDetailsLike {
	url: string;
}

export interface WebContentsSecurityLike {
	on: (event: "will-navigate", listener: (event: NavigationEventLike, url: string) => void) => void;
	setWindowOpenHandler: (handler: (details: WindowOpenDetailsLike) => { action: "allow" | "deny" }) => void;
}

interface ExternalShellLike {
	openExternal: (url: string) => Promise<void>;
}

export function installWindowSecurity(input: {
	webContents: WebContentsSecurityLike;
	shell: ExternalShellLike;
	appUrl: string;
}): void {
	input.webContents.on("will-navigate", (event, url) => {
		if (isAllowedAppNavigation(url, input.appUrl)) {
			return;
		}
		event.preventDefault();
		openSafeExternal(input.shell, url);
	});

	input.webContents.setWindowOpenHandler(({ url }) => {
		openSafeExternal(input.shell, url);
		return { action: "deny" };
	});
}

function isAllowedAppNavigation(url: string, appUrl: string): boolean {
	try {
		const target = new URL(url);
		const app = new URL(appUrl);
		if (app.protocol === "http:" || app.protocol === "https:") {
			return target.origin === app.origin;
		}
		return target.href === app.href;
	} catch {
		return false;
	}
}

function openSafeExternal(shell: ExternalShellLike, url: string): void {
	const safeUrl = safeExternalUrl(url);
	if (!safeUrl) {
		return;
	}
	void shell.openExternal(safeUrl).catch(() => undefined);
}

function safeExternalUrl(url: string): string | undefined {
	try {
		const parsed = new URL(url);
		if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.username || parsed.password) {
			return undefined;
		}
		return parsed.href;
	} catch {
		return undefined;
	}
}
