import { ipcMain, Menu, type BrowserWindow, type IpcMainEvent, type MenuItemConstructorOptions } from "electron";
import {
	commandApplies,
	commandBlock,
	type CommandFacts,
	type CommandId,
	commandLabel,
	COMMANDS,
	NO_COMMAND_FACTS,
	parseCommandFacts,
} from "../../shared/commands.js";
import { NATIVE_MENU_STATE_CHANNEL, type IpcPushChannels } from "../../shared/ipc.js";
import { isMainWindowSender } from "../ipc/ipcContext.js";

export interface ApplicationMenuController {
	reset: () => void;
	dispose: () => void;
}

export function installApplicationMenu(getMainWindow: () => BrowserWindow | undefined): ApplicationMenuController {
	const sendCommand = (command: CommandId): void => {
		getMainWindow()?.webContents.send("menu:command" satisfies keyof IpcPushChannels, command);
	};
	let factsKey = "";
	let disposed = false;

	function render(facts: CommandFacts): void {
		if (disposed) {
			return;
		}
		const nextFactsKey = JSON.stringify(facts);
		if (factsKey === nextFactsKey) {
			return;
		}
		factsKey = nextFactsKey;
		Menu.setApplicationMenu(Menu.buildFromTemplate(createApplicationMenuTemplate(sendCommand, facts)));
	}

	function handleFacts(event: IpcMainEvent, value: unknown): void {
		if (!isMainWindowSender(event, getMainWindow)) {
			return;
		}
		const facts = parseCommandFacts(value);
		if (facts) {
			render(facts);
		}
	}

	ipcMain.on(NATIVE_MENU_STATE_CHANNEL, handleFacts);
	render(NO_COMMAND_FACTS);
	return {
		reset: () => render(NO_COMMAND_FACTS),
		dispose: () => {
			if (disposed) {
				return;
			}
			disposed = true;
			ipcMain.off(NATIVE_MENU_STATE_CHANNEL, handleFacts);
		},
	};
}

type MenuSectionSpec = {
	label: string;
	items: MenuEntrySpec[];
};

type MenuEntrySpec =
	| {
			command: CommandId;
			/** Set on a repeat of a command another section already lists with its key. */
			accelerator?: false;
	  }
	| {
			role: NonNullable<MenuItemConstructorOptions["role"]>;
			label?: string;
			accelerator?: string;
			enabled?: (facts: CommandFacts) => boolean;
	  }
	| {
			type: "separator";
	  };

export function createApplicationMenuTemplate(
	sendCommand: (command: CommandId) => void,
	facts: CommandFacts = NO_COMMAND_FACTS,
	platform: NodeJS.Platform = process.platform,
): MenuItemConstructorOptions[] {
	const sectionItems: MenuItemConstructorOptions[] = menuSections(platform).map((section) => ({
		label: section.label,
		submenu: section.items.map((item) => menuEntryToMenuItem(section.label, item, sendCommand, facts)),
	}));

	if (platform !== "darwin") {
		return sectionItems;
	}

	const helpIndex = sectionItems.findIndex((item) => item.label === "Help");
	sectionItems.splice(helpIndex, 0, { role: "windowMenu" });
	return [{ role: "appMenu" }, ...sectionItems];
}

export function nativeMenuCommandId(sectionLabel: string, command: CommandId): string {
	return `native-menu-${sectionLabel.toLowerCase()}-${command}`;
}

// The native Copy and Select All yield their keys to the object commands
// while those are in scope.
const outsideObjectContext = (facts: CommandFacts): boolean => !facts.objectContextFocused;

// The commands the native menu offers. Labels, accelerators and enablement
// come from the command catalogue; this is only where each one sits.
function menuSections(platform: NodeJS.Platform): MenuSectionSpec[] {
	return [
		{
			label: "Providers",
			items: [
				{ command: "new-connection" },
				{ command: "edit-connection" },
				{ command: "import-connections" },
				{ type: "separator" },
				{ command: "command-palette" },
			],
		},
		{
			label: "File",
			items: [
				{ command: "new-tab" },
				{ command: "close-tab" },
				{ type: "separator" },
				{ command: "download" },
				{ command: "upload" },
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
				{ role: "copy", enabled: outsideObjectContext },
				{ role: "paste" },
				{ role: "selectAll", enabled: outsideObjectContext },
				{ type: "separator" },
				{ command: "copy-key" },
				{ command: "copy-uri" },
				{ command: "rename-selection" },
				{ command: "delete-selection" },
				{ type: "separator" },
				{ command: "select-all" },
			],
		},
		{
			label: "View",
			items: [
				{ command: "toggle-inspector" },
				{ command: "toggle-transfers" },
				{ command: "toggle-diagnostics" },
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
				{ command: "back" },
				{ command: "forward" },
				{ command: "up" },
				{ type: "separator" },
				{ command: "focus-path" },
				{ command: "refresh" },
			],
		},
		{
			label: "Help",
			items: [
				{ command: "command-palette", accelerator: false },
				{ command: "toggle-diagnostics" },
				...(platform === "darwin" ? [] : ([{ type: "separator" }, { role: "about" }] satisfies MenuEntrySpec[])),
			],
		},
	];
}

function menuEntryToMenuItem(
	sectionLabel: string,
	item: MenuEntrySpec,
	sendCommand: (command: CommandId) => void,
	facts: CommandFacts,
): MenuItemConstructorOptions {
	if ("command" in item) {
		const { command } = item;
		const label = commandLabel(command, facts, "menu");
		const key = COMMANDS[command].key;
		return {
			id: nativeMenuCommandId(sectionLabel, command),
			label,
			accessibilityLabel: label,
			enabled:
				facts.ready &&
				!facts.transientSurfaceOpen &&
				commandApplies(command, facts) &&
				!commandBlock(command, facts) &&
				(key?.scope !== "objects" || facts.objectContextFocused),
			...(key && item.accelerator !== false ? { accelerator: key.chord } : {}),
			acceleratorWorksWhenHidden: false,
			click: () => sendCommand(command),
		};
	}
	if ("role" in item) {
		return {
			role: item.role,
			...(item.label ? { label: item.label } : {}),
			...(item.accelerator ? { accelerator: item.accelerator } : {}),
			...(item.enabled ? { enabled: item.enabled(facts) } : {}),
		};
	}
	return { type: "separator" };
}
