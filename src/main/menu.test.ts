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
});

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
