import { ipcMain, Menu, type BrowserWindow, type IpcMainEvent, type MenuItemConstructorOptions } from "electron";
import { isRecord } from "../../shared/guards.js";
import { NATIVE_MENU_STATE_CHANNEL, type IpcPushChannels } from "../../shared/ipc.js";
import type { NativeMenuCommand, NativeMenuState } from "../../shared/types.js";
import { isMainWindowSender } from "../ipc/ipcContext.js";

export interface ApplicationMenuController {
	reset: () => void;
	dispose: () => void;
}

export function installApplicationMenu(getMainWindow: () => BrowserWindow | undefined): ApplicationMenuController {
	const sendCommand = (command: NativeMenuCommand): void => {
		getMainWindow()?.webContents.send("menu:command" satisfies keyof IpcPushChannels, command);
	};
	let stateKey = "";
	let disposed = false;

	function render(state: NativeMenuState): void {
		if (disposed) {
			return;
		}
		const nextStateKey = JSON.stringify(state);
		if (stateKey === nextStateKey) {
			return;
		}
		stateKey = nextStateKey;
		Menu.setApplicationMenu(Menu.buildFromTemplate(createApplicationMenuTemplate(sendCommand, state)));
	}

	function handleState(event: IpcMainEvent, value: unknown): void {
		if (!isMainWindowSender(event, getMainWindow)) {
			return;
		}
		const state = parseNativeMenuState(value);
		if (state) {
			render(state);
		}
	}

	ipcMain.on(NATIVE_MENU_STATE_CHANNEL, handleState);
	render(INITIAL_NATIVE_MENU_STATE);
	return {
		reset: () => render(INITIAL_NATIVE_MENU_STATE),
		dispose: () => {
			if (disposed) {
				return;
			}
			disposed = true;
			ipcMain.off(NATIVE_MENU_STATE_CHANNEL, handleState);
		},
	};
}

type NativeMenuSender = (command: NativeMenuCommand) => void;

type MenuSectionSpec = {
	label: string;
	items: MenuEntrySpec[];
};

type MenuEntrySpec =
	| {
			label: string | ((state: NativeMenuState) => string);
			command: NativeMenuCommand;
			accelerator?: string;
	  }
	| {
			role: NonNullable<MenuItemConstructorOptions["role"]>;
			label?: string;
			accelerator?: string;
			enabled?: (state: NativeMenuState) => boolean;
	  }
	| {
			type: "separator";
	  };

export function createApplicationMenuTemplate(
	sendCommand: NativeMenuSender,
	state: NativeMenuState = INITIAL_NATIVE_MENU_STATE,
	platform: NodeJS.Platform = process.platform,
): MenuItemConstructorOptions[] {
	const sections = menuSections(platform);
	const sectionItems: MenuItemConstructorOptions[] = sections.map((section) => ({
		label: section.label,
		submenu: section.items.map((item) => menuEntryToMenuItem(section.label, item, sendCommand, state)),
	}));

	if (platform !== "darwin") {
		return sectionItems;
	}

	const helpIndex = sectionItems.findIndex((item) => item.label === "Help");
	sectionItems.splice(helpIndex, 0, { role: "windowMenu" });
	return [{ role: "appMenu" }, ...sectionItems];
}

export function nativeMenuCommandId(sectionLabel: string, command: NativeMenuCommand): string {
	return `native-menu-${sectionLabel.toLowerCase()}-${command}`;
}

function isNativeMenuCommandEnabled(command: NativeMenuCommand, state: NativeMenuState): boolean {
	if (!state.ready || state.transientSurfaceOpen) {
		return false;
	}

	switch (command) {
		case "command-palette":
		case "new-connection":
		case "new-tab":
		case "toggle-inspector":
		case "toggle-transfers":
		case "toggle-diagnostics":
			return true;
		case "edit-connection":
			return state.activeConnection;
		case "import-connections":
			return state.importAvailable;
		case "close-tab":
			return state.activeTab;
		case "download":
			return !state.downloadPending && state.objectContextFocused && state.selectedRowCount > 0;
		case "copy-key":
		case "rename-selection":
		case "delete-selection":
			return state.objectContextFocused && state.selectedRowCount > 0;
		case "copy-uri":
			return state.objectContextFocused && state.selectedRowCount > 0 && state.bucketOpen;
		case "upload":
			return state.objectContextFocused && state.bucketOpen;
		case "select-all":
			return state.objectContextFocused && state.loadedRowCount > 0;
		case "back":
			return state.canGoBack;
		case "forward":
			return state.canGoForward;
		case "up":
			return state.canGoUp;
		case "focus-path":
			return state.activeTab && state.activeConnection;
		case "refresh":
			return state.bucketOpen;
	}
}

function menuSections(platform: NodeJS.Platform): MenuSectionSpec[] {
	return [
		{
			label: "Providers",
			items: [
				{ label: "New Connection…", accelerator: "CmdOrCtrl+N", command: "new-connection" },
				{ label: "Edit Active Connection…", command: "edit-connection" },
				{ label: "Import Connections…", command: "import-connections" },
				{ type: "separator" },
				{ label: "Show All Commands…", accelerator: "CmdOrCtrl+K", command: "command-palette" },
			],
		},
		{
			label: "File",
			items: [
				{ label: "New Tab", accelerator: "CmdOrCtrl+T", command: "new-tab" },
				{ label: "Close Tab", accelerator: "CmdOrCtrl+W", command: "close-tab" },
				{ type: "separator" },
				{ label: "Download Selection", accelerator: "CmdOrCtrl+D", command: "download" },
				{ label: "Upload Files or Folders…", accelerator: "CmdOrCtrl+U", command: "upload" },
				...(platform === "darwin" ? [] : ([{ type: "separator" }, { role: "quit" }] satisfies MenuEntrySpec[])),
			],
		},
		{
			label: "Edit",
			items: [
				{ role: "undo" },
				{ role: "redo" },
				{ type: "separator" },
				{ role: "cut" },
				{ role: "copy", enabled: (state) => !state.objectContextFocused },
				{ role: "paste" },
				{ role: "selectAll", enabled: (state) => !state.objectContextFocused },
				{ type: "separator" },
				{ label: "Copy Selected Keys", accelerator: "CmdOrCtrl+C", command: "copy-key" },
				{
					label: "Copy Selected S3 URIs",
					accelerator: "CmdOrCtrl+Shift+C",
					command: "copy-uri",
				},
				{ label: "Rename Selection…", accelerator: "F2", command: "rename-selection" },
				{ label: "Delete Selection…", accelerator: "Delete", command: "delete-selection" },
				{ type: "separator" },
				{
					label: "Select All Loaded Rows",
					accelerator: "CmdOrCtrl+A",
					command: "select-all",
				},
			],
		},
		{
			label: "View",
			items: [
				{
					label: (state) => `${state.inspectorOpen ? "Hide" : "Show"} Inspector`,
					accelerator: "CmdOrCtrl+I",
					command: "toggle-inspector",
				},
				{
					label: (state) => `${state.transferDrawerOpen ? "Hide" : "Show"} Activity`,
					command: "toggle-transfers",
				},
				{
					label: (state) => `${state.diagnosticsOpen ? "Hide" : "Show"} Diagnostics`,
					command: "toggle-diagnostics",
				},
				{ type: "separator" },
				{ role: "togglefullscreen" },
				{ type: "separator" },
				{ role: "reload", label: "Reload Window", accelerator: "CmdOrCtrl+Shift+R" },
				{ role: "toggleDevTools" },
			],
		},
		{
			label: "Go",
			items: [
				{ label: "Back", accelerator: "Alt+Left", command: "back" },
				{ label: "Forward", accelerator: "Alt+Right", command: "forward" },
				{ label: "Up One Level", accelerator: "Alt+Up", command: "up" },
				{ type: "separator" },
				{ label: "Focus Location", accelerator: "CmdOrCtrl+L", command: "focus-path" },
				{ label: "Refresh Objects", accelerator: "CmdOrCtrl+R", command: "refresh" },
			],
		},
		{
			label: "Help",
			items: [
				{ label: "Show All Commands…", command: "command-palette" },
				{
					label: (state) => `${state.diagnosticsOpen ? "Hide" : "Show"} Diagnostics`,
					command: "toggle-diagnostics",
				},
				...(platform === "darwin" ? [] : ([{ type: "separator" }, { role: "about" }] satisfies MenuEntrySpec[])),
			],
		},
	];
}

function menuEntryToMenuItem(
	sectionLabel: string,
	item: MenuEntrySpec,
	sendCommand: NativeMenuSender,
	state: NativeMenuState,
): MenuItemConstructorOptions {
	if ("command" in item) {
		const label = typeof item.label === "function" ? item.label(state) : item.label;
		return {
			id: nativeMenuCommandId(sectionLabel, item.command),
			label,
			accessibilityLabel: label,
			enabled: isNativeMenuCommandEnabled(item.command, state),
			...(item.accelerator ? { accelerator: item.accelerator } : {}),
			acceleratorWorksWhenHidden: false,
			click: () => sendCommand(item.command),
		};
	}
	if ("role" in item) {
		return {
			role: item.role,
			...(item.label ? { label: item.label } : {}),
			...(item.accelerator ? { accelerator: item.accelerator } : {}),
			...(item.enabled ? { enabled: item.enabled(state) } : {}),
		};
	}
	return { type: "separator" };
}

export const INITIAL_NATIVE_MENU_STATE: NativeMenuState = {
	ready: false,
	activeConnection: false,
	activeTab: false,
	bucketOpen: false,
	importAvailable: false,
	loadedRowCount: 0,
	selectedRowCount: 0,
	objectContextFocused: false,
	transientSurfaceOpen: false,
	canGoBack: false,
	canGoForward: false,
	canGoUp: false,
	inspectorOpen: false,
	transferDrawerOpen: false,
	diagnosticsOpen: false,
	downloadPending: false,
};

const BOOLEAN_KEYS = [
	"ready",
	"activeConnection",
	"activeTab",
	"bucketOpen",
	"importAvailable",
	"objectContextFocused",
	"transientSurfaceOpen",
	"canGoBack",
	"canGoForward",
	"canGoUp",
	"inspectorOpen",
	"transferDrawerOpen",
	"diagnosticsOpen",
	"downloadPending",
] as const satisfies readonly (keyof NativeMenuState)[];

export function parseNativeMenuState(value: unknown): NativeMenuState | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	for (const key of BOOLEAN_KEYS) {
		if (typeof value[key] !== "boolean") {
			return undefined;
		}
	}
	if (!isCount(value.loadedRowCount) || !isCount(value.selectedRowCount)) {
		return undefined;
	}
	return value as unknown as NativeMenuState;
}

function isCount(value: unknown): value is number {
	return Number.isSafeInteger(value) && Number(value) >= 0;
}
