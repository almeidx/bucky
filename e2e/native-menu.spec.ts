import { expect, test, type ElectronApplication } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("keeps native menus synchronized with renderer focus and transient surfaces", async () => {
  const { app, close } = await launchBuckyE2eApp();
  try {
    const page = await app.firstWindow();
    const objectList = page.getByRole("grid", { name: "Object list" });
    const manifestRow = objectList.getByRole("rowheader", { name: "manifest.json" });
    await expect(manifestRow).toBeVisible();

    const topLevel = await app.evaluate(({ Menu }) =>
      Menu.getApplicationMenu()?.items.map((item) => ({
        label: item.label,
        role: item.role,
        submenu: item.submenu?.items.map((child) => ({ label: child.label, role: child.role })),
      })),
    );
    expect(topLevel).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "Providers" }),
        expect.objectContaining({ label: "File" }),
        expect.objectContaining({ label: "Edit" }),
        expect.objectContaining({ label: "View" }),
        expect.objectContaining({ label: "Go" }),
        expect.objectContaining({ label: "Help" }),
      ]),
    );
    if (process.platform === "darwin") {
      expect(topLevel?.[0]?.role?.toLowerCase()).toBe("appmenu");
      expect(topLevel?.some((item) => item.role?.toLowerCase() === "windowmenu")).toBe(true);
    }
    const aboutMenu =
      process.platform === "darwin"
        ? topLevel?.find((item) => item.role?.toLowerCase() === "appmenu")
        : topLevel?.find((item) => item.label === "Help");
    expect(aboutMenu?.submenu).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: expect.stringMatching(/^about$/iu) }),
      ]),
    );

    await manifestRow.click();
    await objectList.focus();
    await expect
      .poll(() => nativeMenuItem(app, "native-menu-edit-copy-key"))
      .toMatchObject({ enabled: true, label: "Copy Selected Keys" });
    await expect
      .poll(() => nativeMenuItem(app, "native-menu-file-download"))
      .toMatchObject({ enabled: true, label: "Download Selection…" });

    const pathInput = page.getByRole("textbox", { name: "Path or S3 URI" });
    await pathInput.focus();
    await expect
      .poll(() => nativeMenuItem(app, "native-menu-edit-copy-key"))
      .toMatchObject({ enabled: false });

    await clickNativeMenuItem(app, "native-menu-providers-new-connection");
    const nativeConnectionDialog = page.getByRole("dialog", { name: "New Connection" });
    await expect(nativeConnectionDialog.getByLabel("Display name")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(nativeConnectionDialog).toHaveCount(0);
    await expect(pathInput).toBeFocused();

    await page.getByRole("button", { name: "New connection" }).click();
    await expect(page.getByRole("dialog", { name: "New Connection" })).toBeVisible();
    await expect
      .poll(() => nativeMenuItem(app, "native-menu-providers-new-connection"))
      .toMatchObject({ enabled: false });
    await expect
      .poll(() => nativeMenuItem(app, "native-menu-view-toggle-inspector"))
      .toMatchObject({ enabled: false });
  } finally {
    await close();
  }
});

async function clickNativeMenuItem(app: ElectronApplication, id: string): Promise<void> {
  await app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId);
    if (!item) {
      throw new Error(`Native menu item ${itemId} was not found.`);
    }
    item.click();
  }, id);
}

async function nativeMenuItem(
  app: ElectronApplication,
  id: string,
): Promise<{ enabled: boolean; label: string } | undefined> {
  return app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId);
    return item ? { enabled: item.enabled, label: item.label } : undefined;
  }, id);
}
