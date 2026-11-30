import type { IpcMainEvent, MenuItemConstructorOptions } from "electron";
/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type CommandFacts, NO_COMMAND_FACTS } from "../../shared/commands.js";

const electronMock = vi.hoisted(() => {
	const listeners = new Map<string, (event: IpcMainEvent, value: unknown) => void>();
	return {
		listeners,
		ipcMain: {
			on: vi.fn((channel: string, listener: (event: IpcMainEvent, value: unknown) => void) => {
				if (listeners.has(channel)) {
					throw new Error(`IPC listener already registered for ${channel}`);
				}
				listeners.set(channel, listener);
			}),
			off: vi.fn((channel: string, listener: (event: IpcMainEvent, value: unknown) => void) => {
				if (listeners.get(channel) === listener) {
					listeners.delete(channel);
				}
			}),
		},
		Menu: {
			buildFromTemplate: vi.fn((template: MenuItemConstructorOptions[]) => template),
			setApplicationMenu: vi.fn(),
		},
	};
});

vi.mock("electron", () => ({
	ipcMain: electronMock.ipcMain,
	Menu: electronMock.Menu,
}));

describe("application menu", () => {
	const originalPlatform = process.platform;

	beforeEach(() => {
		electronMock.listeners.clear();
		electronMock.ipcMain.on.mockClear();
		electronMock.ipcMain.off.mockClear();
		electronMock.Menu.buildFromTemplate.mockClear();
		electronMock.Menu.setApplicationMenu.mockClear();
	});

	afterEach(() => {
		Object.defineProperty(process, "platform", { value: originalPlatform });
	});

	it("keeps Quit and About in the app's own menus off macOS", async () => {
		const { template } = await installedMenu(activeMenuState(), "linux");

		expect(template.map((item) => item.role).filter(Boolean)).toEqual([]);
		expect(menuItems(template).map((item) => item.role)).toEqual(expect.arrayContaining(["quit", "about"]));
	});

	it("preserves native macOS application and window menus without absorbing Providers", async () => {
		const { template } = await installedMenu(activeMenuState(), "darwin");

		expect(template[0]).toMatchObject({ role: "appMenu" });
		expect(template.some((item) => item.label === "Providers")).toBe(true);
		expect(template.some((item) => item.role === "windowMenu")).toBe(true);
		expect(template.at(-1)).toMatchObject({ label: "Help" });
		expect(menuItems(template).some((item) => item.role === "quit" || item.role === "about")).toBe(false);
	});

	it("registers each accelerator once even when a command appears in two menus", async () => {
		const { template } = await installedMenu();
		const paletteItems = menuItems(template).filter((item) => item.id?.endsWith("-command-palette"));
		const accelerators = menuItems(template).flatMap((item) => (item.accelerator ? [item.accelerator] : []));

		expect(paletteItems.map((item) => item.accelerator)).toEqual(["CmdOrCtrl+K", undefined]);
		expect(new Set(accelerators).size).toBe(accelerators.length);
	});

	it("disables unavailable object and navigation commands while retaining native edit roles", async () => {
		const { template } = await installedMenu({
			...activeMenuState(),
			objectContextFocused: false,
			selectedRowCount: 0,
			canGoBack: false,
			transientSurfaceOpen: true,
		});

		expect(menuItemById(template, "native-menu-edit-copy-key")?.enabled).toBe(false);
		expect(menuItemById(template, "native-menu-go-back")?.enabled).toBe(false);
		expect(menuItemById(template, "native-menu-providers-new-connection")?.enabled).toBe(false);
		expect(menuItems(template).find((item) => item.role === "copy")?.enabled).not.toBe(false);
	});

	it("disables the native download command while preparation is pending", async () => {
		const { template } = await installedMenu({ ...activeMenuState(), downloadPending: true });

		expect(menuItemById(template, "native-menu-file-download")?.enabled).toBe(false);
	});

	it("disables selected S3 URI copy when no bucket is open", async () => {
		const { template } = await installedMenu({ ...activeMenuState(), bucketOpen: false });

		expect(menuItemById(template, "native-menu-edit-copy-key")?.enabled).toBe(true);
		expect(menuItemById(template, "native-menu-edit-copy-uri")?.enabled).toBe(false);
	});

	it("gives object accelerators precedence only while the object workspace has focus", async () => {
		const { template: objectTemplate } = await installedMenu();
		electronMock.listeners.clear();
		const { template: locationTemplate } = await installedMenu({
			...activeMenuState(),
			objectContextFocused: false,
		});

		expect(menuItems(objectTemplate).find((item) => item.role === "copy")?.enabled).toBe(false);
		expect(menuItems(objectTemplate).find((item) => item.role === "selectAll")?.enabled).toBe(false);
		expect(menuItemById(objectTemplate, "native-menu-edit-copy-key")?.enabled).toBe(true);
		expect(menuItems(locationTemplate).find((item) => item.role === "copy")?.enabled).toBe(true);
		expect(menuItemById(locationTemplate, "native-menu-edit-copy-key")?.enabled).toBe(false);
	});

	it("updates contextual menu state only from the active renderer", async () => {
		const { template, webContents } = await installedMenu();
		const listener = electronMock.listeners.get("menu:state");

		expect(menuItemById(template, "native-menu-edit-copy-key")).toMatchObject({
			enabled: true,
		});
		expect(menuItemById(template, "native-menu-view-toggle-inspector")).toMatchObject({
			label: "Hide Inspector",
		});

		const buildCount = electronMock.Menu.buildFromTemplate.mock.calls.length;
		listener?.({ sender: {} } as never, { ...activeMenuState(), inspectorOpen: false });
		listener?.({ sender: webContents } as never, { ready: true });
		expect(electronMock.Menu.buildFromTemplate).toHaveBeenCalledTimes(buildCount);
	});

	it("sends native menu commands to the active renderer window", async () => {
		const { template, webContents } = await installedMenu();

		clickMenuItem(template, "Go", "Refresh Objects");
		expect(webContents.send).toHaveBeenCalledWith("menu:command", "refresh");
	});

	it("falls back to the disabled startup menu when the controller is reset", async () => {
		const { controller } = await installedMenu();

		controller.reset();

		const template = electronMock.Menu.buildFromTemplate.mock.lastCall![0];
		expect(menuItemById(template, "native-menu-go-refresh")?.enabled).toBe(false);
		expect(electronMock.Menu.setApplicationMenu).toHaveBeenLastCalledWith(template);
	});

	it("disposes the state listener before a menu controller is reinstalled", async () => {
		const { installApplicationMenu } = await import("./menu.js");
		const getMainWindow = () => undefined;
		const controller = installApplicationMenu(getMainWindow);

		expect(() => installApplicationMenu(getMainWindow)).toThrow("IPC listener already registered for menu:state");

		controller.dispose();
		controller.dispose();
		expect(electronMock.listeners.has("menu:state")).toBe(false);
		installApplicationMenu(getMainWindow);
		expect(electronMock.listeners.has("menu:state")).toBe(true);
	});
});

/** Installs the menu for a window and delivers `facts` from it, as the renderer does. */
async function installedMenu(facts: CommandFacts = activeMenuState(), platform: NodeJS.Platform = "linux") {
	Object.defineProperty(process, "platform", { value: platform });
	const { installApplicationMenu } = await import("./menu.js");
	const webContents = { send: vi.fn() };
	const controller = installApplicationMenu(() => ({ webContents }) as never);
	electronMock.listeners.get("menu:state")?.({ sender: webContents } as never, facts);
	return { controller, template: electronMock.Menu.buildFromTemplate.mock.lastCall![0], webContents };
}

function activeMenuState(): CommandFacts {
	return {
		...NO_COMMAND_FACTS,
		ready: true,
		activeConnection: true,
		activeTab: true,
		bucketOpen: true,
		importAvailable: true,
		loadedRowCount: 5,
		selectedRowCount: 2,
		objectContextFocused: true,
		canGoBack: true,
		canGoForward: true,
		canGoUp: true,
		inspectorOpen: true,
		diagnosticsOpen: true,
	};
}

function menuItems(template: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
	return template.flatMap((item) => (Array.isArray(item.submenu) ? item.submenu : []));
}

function menuItemById(template: MenuItemConstructorOptions[], id: string): MenuItemConstructorOptions | undefined {
	return menuItems(template).find((item) => item.id === id);
}

function clickMenuItem(template: MenuItemConstructorOptions[], menuLabel: string, itemLabel: string): void {
	const menu = template.find((item) => item.label === menuLabel);
	const submenu = Array.isArray(menu?.submenu) ? menu.submenu : [];
	const menuItem = submenu.find((item) => item.label === itemLabel);
	expect(menuItem, `Missing ${menuLabel} > ${itemLabel}`).toBeDefined();
	menuItem?.click?.({} as never, {} as never, {} as never);
}
