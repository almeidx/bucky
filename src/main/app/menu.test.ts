/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcMainEvent, MenuItemConstructorOptions } from "electron";
import type { NativeMenuState } from "../../shared/types.js";
import { INITIAL_NATIVE_MENU_STATE, parseNativeMenuState } from "./nativeMenuState.js";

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
  beforeEach(() => {
    electronMock.listeners.clear();
    electronMock.ipcMain.on.mockClear();
    electronMock.ipcMain.off.mockClear();
    electronMock.Menu.buildFromTemplate.mockClear();
    electronMock.Menu.setApplicationMenu.mockClear();
  });

  it("defines the requested desktop menu sections", async () => {
    const { createApplicationMenuTemplate } = await import("./menu.js");
    const template = createApplicationMenuTemplate(vi.fn(), activeMenuState(), "linux");

    expect(template.map((item) => item.label)).toEqual([
      "Providers",
      "File",
      "Edit",
      "View",
      "Go",
      "Help",
    ]);
    const helpMenu = template.find((item) => item.label === "Help");
    const helpItems = Array.isArray(helpMenu?.submenu) ? helpMenu.submenu : [];
    expect(helpItems).toEqual(expect.arrayContaining([expect.objectContaining({ role: "about" })]));
  });

  it("preserves native macOS application and window menus without absorbing Providers", async () => {
    const { createApplicationMenuTemplate } = await import("./menu.js");
    const template = createApplicationMenuTemplate(vi.fn(), activeMenuState(), "darwin");

    expect(template[0]).toMatchObject({ role: "appMenu" });
    expect(template.some((item) => item.label === "Providers")).toBe(true);
    expect(template.some((item) => item.role === "windowMenu")).toBe(true);
    expect(template.at(-1)).toMatchObject({ label: "Help" });
    expect(menuItems(template).some((item) => item.role === "quit")).toBe(false);
  });

  it("wires every custom command with polished labels and accelerators", async () => {
    const { createApplicationMenuTemplate } = await import("./menu.js");
    const send = vi.fn();
    const customItems = menuItems(
      createApplicationMenuTemplate(send, activeMenuState(), "linux"),
    ).filter((item) => typeof item.click === "function");

    expect(
      customItems.map((item) => [item.label, item.accelerator ?? "", commandFromClick(send, item)]),
    ).toEqual([
      ["New Connection…", "CmdOrCtrl+N", "new-connection"],
      ["Edit Active Connection…", "", "edit-connection"],
      ["Import Connections…", "", "import-connections"],
      ["Show All Commands…", "CmdOrCtrl+K", "command-palette"],
      ["New Tab", "CmdOrCtrl+T", "new-tab"],
      ["Close Tab", "CmdOrCtrl+W", "close-tab"],
      ["Download Selection", "CmdOrCtrl+D", "download"],
      ["Upload Files or Folders…", "CmdOrCtrl+U", "upload"],
      ["Copy Selected Keys", "CmdOrCtrl+C", "copy-key"],
      ["Copy Selected S3 URIs", "CmdOrCtrl+Shift+C", "copy-uri"],
      ["Rename Selection…", "F2", "rename-selection"],
      ["Delete Selection…", "Delete", "delete-selection"],
      ["Select All Loaded Rows", "CmdOrCtrl+A", "select-all"],
      ["Hide Inspector", "CmdOrCtrl+I", "toggle-inspector"],
      ["Show Transfers", "", "toggle-transfers"],
      ["Hide Diagnostics", "", "toggle-diagnostics"],
      ["Back", "Alt+Left", "back"],
      ["Forward", "Alt+Right", "forward"],
      ["Up One Level", "Alt+Up", "up"],
      ["Focus Location", "CmdOrCtrl+L", "focus-path"],
      ["Refresh Objects", "CmdOrCtrl+R", "refresh"],
      ["Show All Commands…", "", "command-palette"],
      ["Hide Diagnostics", "", "toggle-diagnostics"],
    ]);
  });

  it("disables unavailable object and navigation commands while retaining native edit roles", async () => {
    const { createApplicationMenuTemplate, nativeMenuCommandId } =
      await import("./menuTemplate.js");
    const template = createApplicationMenuTemplate(vi.fn(), {
      ...activeMenuState(),
      objectContextFocused: false,
      selectedRowCount: 0,
      canGoBack: false,
      transientSurfaceOpen: true,
    });

    expect(menuItemById(template, nativeMenuCommandId("Edit", "copy-key"))?.enabled).toBe(false);
    expect(menuItemById(template, nativeMenuCommandId("Go", "back"))?.enabled).toBe(false);
    expect(
      menuItemById(template, nativeMenuCommandId("Providers", "new-connection"))?.enabled,
    ).toBe(false);
    expect(menuItems(template).find((item) => item.role === "copy")?.enabled).not.toBe(false);
  });

  it("disables the native download command while preparation is pending", async () => {
    const { createApplicationMenuTemplate, nativeMenuCommandId } =
      await import("./menuTemplate.js");
    const template = createApplicationMenuTemplate(vi.fn(), {
      ...activeMenuState(),
      downloadPending: true,
    });

    expect(menuItemById(template, nativeMenuCommandId("File", "download"))?.enabled).toBe(false);
  });

  it("disables selected S3 URI copy when no bucket is open", async () => {
    const { createApplicationMenuTemplate, nativeMenuCommandId } =
      await import("./menuTemplate.js");
    const template = createApplicationMenuTemplate(vi.fn(), {
      ...activeMenuState(),
      bucketOpen: false,
    });

    expect(menuItemById(template, nativeMenuCommandId("Edit", "copy-key"))?.enabled).toBe(true);
    expect(menuItemById(template, nativeMenuCommandId("Edit", "copy-uri"))?.enabled).toBe(false);
  });

  it("gives object accelerators precedence only while the object workspace has focus", async () => {
    const { createApplicationMenuTemplate, nativeMenuCommandId } =
      await import("./menuTemplate.js");
    const objectTemplate = createApplicationMenuTemplate(vi.fn(), activeMenuState());
    const locationTemplate = createApplicationMenuTemplate(vi.fn(), {
      ...activeMenuState(),
      objectContextFocused: false,
    });

    expect(menuItems(objectTemplate).find((item) => item.role === "copy")?.enabled).toBe(false);
    expect(menuItems(objectTemplate).find((item) => item.role === "selectAll")?.enabled).toBe(
      false,
    );
    expect(menuItemById(objectTemplate, nativeMenuCommandId("Edit", "copy-key"))?.enabled).toBe(
      true,
    );
    expect(menuItems(locationTemplate).find((item) => item.role === "copy")?.enabled).toBe(true);
    expect(menuItemById(locationTemplate, nativeMenuCommandId("Edit", "copy-key"))?.enabled).toBe(
      false,
    );
  });

  it("updates contextual menu state only from the active renderer", async () => {
    const { installApplicationMenu } = await import("./menu.js");
    const { nativeMenuCommandId } = await import("./menuTemplate.js");
    const webContents = { send: vi.fn() };
    installApplicationMenu(() => ({ webContents }) as never);
    const listener = electronMock.listeners.get("menu:state");
    expect(listener).toBeDefined();

    listener?.({ sender: webContents } as never, activeMenuState());

    const template = electronMock.Menu.buildFromTemplate.mock.lastCall?.[0];
    expect(template).toBeDefined();
    expect(menuItemById(template!, nativeMenuCommandId("Edit", "copy-key"))).toMatchObject({
      enabled: true,
    });
    expect(menuItemById(template!, nativeMenuCommandId("View", "toggle-inspector"))).toMatchObject({
      label: "Hide Inspector",
    });

    const buildCount = electronMock.Menu.buildFromTemplate.mock.calls.length;
    listener?.({ sender: {} } as never, activeMenuState());
    listener?.({ sender: webContents } as never, { ready: true });
    expect(electronMock.Menu.buildFromTemplate).toHaveBeenCalledTimes(buildCount);
  });

  it("sends native menu commands to the active renderer window", async () => {
    const { installApplicationMenu } = await import("./menu.js");
    const webContents = { send: vi.fn() };
    installApplicationMenu(() => ({ webContents }) as never);
    electronMock.listeners.get("menu:state")?.({ sender: webContents } as never, activeMenuState());

    const template = electronMock.Menu.buildFromTemplate.mock.lastCall?.[0];
    expect(template).toBeDefined();
    clickMenuItem(template!, "Go", "Refresh Objects");
    expect(webContents.send).toHaveBeenCalledWith("menu:command", "refresh");
  });

  it("disposes the state listener before a menu controller is reinstalled", async () => {
    const { installApplicationMenu } = await import("./menu.js");
    const getMainWindow = () => undefined;
    const controller = installApplicationMenu(getMainWindow);
    const listener = electronMock.listeners.get("menu:state");

    expect(() => installApplicationMenu(getMainWindow)).toThrow(
      "IPC listener already registered for menu:state",
    );

    controller.dispose();
    controller.dispose();
    expect(electronMock.ipcMain.off).toHaveBeenCalledOnce();
    expect(electronMock.ipcMain.off).toHaveBeenCalledWith("menu:state", listener);
    expect(electronMock.listeners.has("menu:state")).toBe(false);
    expect(() => installApplicationMenu(getMainWindow)).not.toThrow();
  });
});

describe("native menu state", () => {
  it("accepts a complete renderer state", () => {
    const state = {
      ...INITIAL_NATIVE_MENU_STATE,
      ready: true,
      activeTab: true,
      selectedRowCount: 2,
    };

    expect(parseNativeMenuState(state)).toEqual(state);
  });

  it.each([
    { name: "a missing payload", state: undefined },
    { name: "a non-boolean flag", state: { ...INITIAL_NATIVE_MENU_STATE, ready: "yes" } },
    { name: "a negative row count", state: { ...INITIAL_NATIVE_MENU_STATE, selectedRowCount: -1 } },
    {
      name: "a fractional row count",
      state: { ...INITIAL_NATIVE_MENU_STATE, loadedRowCount: 1.5 },
    },
  ])("rejects renderer state with $name", ({ state }) => {
    expect(parseNativeMenuState(state)).toBeUndefined();
  });
});

function activeMenuState(): NativeMenuState {
  return {
    ...INITIAL_NATIVE_MENU_STATE,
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

function menuItemById(
  template: MenuItemConstructorOptions[],
  id: string,
): MenuItemConstructorOptions | undefined {
  return menuItems(template).find((item) => item.id === id);
}

function commandFromClick(
  send: ReturnType<typeof vi.fn>,
  item: MenuItemConstructorOptions,
): unknown {
  send.mockClear();
  item.click?.({} as never, {} as never, {} as never);
  return send.mock.lastCall?.[0];
}

function clickMenuItem(
  template: MenuItemConstructorOptions[],
  menuLabel: string,
  itemLabel: string,
): void {
  const menu = template.find((item) => item.label === menuLabel);
  const submenu = Array.isArray(menu?.submenu) ? menu.submenu : [];
  const menuItem = submenu.find((item) => item.label === itemLabel);
  expect(menuItem, `Missing ${menuLabel} > ${itemLabel}`).toBeDefined();
  menuItem?.click?.({} as never, {} as never, {} as never);
}
