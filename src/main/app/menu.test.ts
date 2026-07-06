/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { MenuItemConstructorOptions } from "electron";

const electronMock = vi.hoisted(() => ({
  Menu: {
    buildFromTemplate: vi.fn((template: MenuItemConstructorOptions[]) => template),
    setApplicationMenu: vi.fn(),
  },
}));

vi.mock("electron", () => ({
  Menu: electronMock.Menu,
}));

describe("application menu", () => {
  it("defines native desktop menus for explorer commands", async () => {
    const { createApplicationMenuTemplate } = await import("./menu.js");
    const send = vi.fn();

    const template = createApplicationMenuTemplate(send);

    expect(template.map((item) => item.label)).toEqual([
      "Providers",
      "File",
      "Edit",
      "View",
      "Go",
      "Help",
    ]);
    clickMenuItem(template, "Providers", "New Connection");
    clickMenuItem(template, "File", "New Tab");
    clickMenuItem(template, "Edit", "Copy Selected S3 URIs");
    clickMenuItem(template, "View", "Toggle Inspector");
    clickMenuItem(template, "Go", "Focus Path");
    clickMenuItem(template, "Help", "Command Palette");
    expect(send.mock.calls.map((call) => call[0])).toEqual([
      "new-connection",
      "new-tab",
      "copy-uri",
      "toggle-inspector",
      "focus-path",
      "command-palette",
    ]);
  });

  it("wires every custom native menu command and accelerator", async () => {
    const { createApplicationMenuTemplate } = await import("./menu.js");
    const send = vi.fn();

    const template = createApplicationMenuTemplate(send);
    const customItems = menuItems(template).filter(
      (item) => typeof item.label === "string" && typeof item.click === "function",
    );

    expect(
      customItems.map((item) => [item.label, item.accelerator ?? "", commandFromClick(send, item)]),
    ).toEqual([
      ["New Connection", "CmdOrCtrl+N", "new-connection"],
      ["Edit Active Connection", "", "edit-connection"],
      ["Import Connections", "", "import-connections"],
      ["Command Palette", "CmdOrCtrl+K", "command-palette"],
      ["New Tab", "CmdOrCtrl+T", "new-tab"],
      ["Close Tab", "CmdOrCtrl+W", "close-tab"],
      ["Download Selection", "CmdOrCtrl+D", "download"],
      ["Upload Files or Folders", "CmdOrCtrl+U", "upload"],
      ["Copy Selected Keys", "CmdOrCtrl+C", "copy-key"],
      ["Copy Selected S3 URIs", "CmdOrCtrl+Shift+C", "copy-uri"],
      ["Select All Loaded Rows", "CmdOrCtrl+A", "select-all"],
      ["Toggle Inspector", "CmdOrCtrl+I", "toggle-inspector"],
      ["Toggle Transfers", "", "toggle-transfers"],
      ["Toggle Diagnostics", "", "toggle-diagnostics"],
      ["Back", "Alt+Left", "back"],
      ["Forward", "Alt+Right", "forward"],
      ["Up", "Alt+Up", "up"],
      ["Focus Path", "CmdOrCtrl+L", "focus-path"],
      ["Refresh", "CmdOrCtrl+R", "refresh"],
      ["Command Palette", "", "command-palette"],
      ["Diagnostics", "", "toggle-diagnostics"],
    ]);
  });

  it("sends native menu commands to the active renderer window", async () => {
    const { installApplicationMenu } = await import("./menu.js");
    const webContents = { send: vi.fn() };

    installApplicationMenu(() => ({ webContents }) as never);

    const template = electronMock.Menu.buildFromTemplate.mock.calls[0]?.[0];
    expect(template).toBeDefined();
    clickMenuItem(template!, "Go", "Refresh");
    expect(electronMock.Menu.setApplicationMenu).toHaveBeenCalledWith(template);
    expect(webContents.send).toHaveBeenCalledWith("menu:command", "refresh");
  });

  it("drops native menu commands when no renderer window is available", async () => {
    const { installApplicationMenu } = await import("./menu.js");

    installApplicationMenu(() => undefined);

    const template = electronMock.Menu.buildFromTemplate.mock.calls[0]?.[0];
    expect(template).toBeDefined();
    expect(() => clickMenuItem(template!, "File", "Download Selection")).not.toThrow();
  });
});

function menuItems(template: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
  return template.flatMap((item) => {
    const submenu = Array.isArray(item.submenu) ? item.submenu : [];
    return [...submenu];
  });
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
