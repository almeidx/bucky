import { expect, test, type ElectronApplication, type Locator, type Page } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("preserves removal context across sidebar, command, native, and compact routes", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByText("manifest.json").first().waitFor();
    await createArchiveConnection(page);

    await page.getByRole("button", { name: "Edit active connection" }).click();
    let editor = page.getByRole("dialog", { name: "Edit Connection" });
    const displayName = editor.getByLabel("Display name");
    await displayName.fill("Unsaved AWS label");
    await editor.getByRole("button", { name: "Remove connection" }).click();

    let confirmation = page.getByRole("alertdialog", { name: "Remove “AWS”?" });
    await expect(confirmation).toHaveAccessibleDescription(
      "AWS S3 · https://s3.amazonaws.com/ · us-east-1 · AKIA...E2E. Bucky will delete this saved connection and its stored secret; buckets and objects are unchanged.",
    );
    await expect(
      confirmation.getByRole("button", { name: "Cancel remove connection" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirmation).toHaveCount(0);
    await expect(editor).toBeVisible();
    await expect(editor.getByLabel("Display name")).toHaveValue("Unsaved AWS label");
    await expect(editor.getByRole("button", { name: "Remove connection" })).toBeFocused();

    await editor.getByRole("button", { name: "Remove connection" }).click();
    confirmation = page.getByRole("alertdialog", { name: "Remove “AWS”?" });
    await confirmation.getByRole("button", { name: "Confirm remove connection" }).click();
    await expect(confirmation).toHaveCount(0);
    const archiveRow = page.getByRole("button", { name: "Select connection Archive account" });
    await expect(archiveRow).toHaveAttribute("aria-current", "page");
    await expect(archiveRow).toBeFocused();

    await page.keyboard.press("Control+K");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.getByRole("option", { name: "Edit Active Connection" }).click();
    editor = page.getByRole("dialog", { name: "Edit Connection" });
    await editor.getByRole("button", { name: "Remove connection" }).click();
    confirmation = page.getByRole("alertdialog", { name: "Remove “Archive account”?" });
    await confirmation.getByRole("button", { name: "Cancel remove connection" }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(editor.getByRole("button", { name: "Remove connection" })).toBeFocused();
    await editor.getByRole("button", { name: "Cancel" }).click();
    await expect(editor).toHaveCount(0);

    await expect
      .poll(() => nativeMenuItemEnabled(app, "native-menu-providers-edit-connection"))
      .toBe(true);
    await clickNativeMenuItem(app, "native-menu-providers-edit-connection");
    editor = page.getByRole("dialog", { name: "Edit Connection" });
    await editor.getByRole("button", { name: "Remove connection" }).click();
    confirmation = page.getByRole("alertdialog", { name: "Remove “Archive account”?" });
    await page.keyboard.press("Escape");
    await expect(confirmation).toHaveCount(0);
    await expect(editor.getByRole("button", { name: "Remove connection" })).toBeFocused();
    await editor.getByRole("button", { name: "Cancel" }).click();
    await expect(editor).toHaveCount(0);

    await page.setViewportSize({ width: 375, height: 700 });
    await expect
      .poll(() => page.evaluate(() => window.matchMedia("(max-width: 1100px)").matches))
      .toBe(true);
    await expect(page.locator('[data-workspace-sidebar-surface="docked"]')).toHaveCount(0);
    const sidebarTrigger = page.getByRole("button", { name: "Toggle Sidebar" });
    await expect(sidebarTrigger).toBeVisible();
    await sidebarTrigger.click();
    const navigation = page.getByRole("dialog", { name: "Navigation" });
    await expect(navigation).toBeVisible();
    await navigation.getByRole("button", { name: "Edit active connection" }).click();
    await expect(navigation).toHaveCount(0);

    editor = page.getByRole("dialog", { name: "Edit Connection" });
    await editor.getByRole("button", { name: "Remove connection" }).click();
    confirmation = page.getByRole("alertdialog", { name: "Remove “Archive account”?" });
    const cancel = confirmation.getByRole("button", { name: "Cancel remove connection" });
    const remove = confirmation.getByRole("button", { name: "Confirm remove connection" });
    await expect(cancel).toBeFocused();
    await expectCompactConfirmation(confirmation, cancel, remove);

    await remove.click();
    await expect(confirmation).toHaveCount(0);
    await expect(navigation).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Connect your first storage account" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Create connection" })).toBeFocused();
  } finally {
    await close();
  }
});

async function createArchiveConnection(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await window.bucky.createConnection({
      displayName: "Archive account",
      provider: "minio",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      acceptedTlsWarning: false,
      pinnedBuckets: ["archive"],
      secret: {
        accessKeyId: "AKIAE2ETEST",
        secretAccessKey: "secret",
      },
    });
  });
  await expect(
    page.getByRole("button", { name: "Select connection Archive account" }),
  ).toBeVisible();
}

async function expectCompactConfirmation(
  confirmation: Locator,
  cancel: Locator,
  remove: Locator,
): Promise<void> {
  const [dialogBox, cancelBox, removeBox] = await Promise.all([
    confirmation.boundingBox(),
    cancel.boundingBox(),
    remove.boundingBox(),
  ]);
  expect(dialogBox).not.toBeNull();
  expect(cancelBox).not.toBeNull();
  expect(removeBox).not.toBeNull();
  expect(dialogBox!.x).toBeGreaterThanOrEqual(15);
  expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(360);
  expect(dialogBox!.y + dialogBox!.height).toBeLessThanOrEqual(685);
  expect(cancelBox!.width).toBeGreaterThanOrEqual(270);
  expect(removeBox!.width).toBeGreaterThanOrEqual(270);
  expect(cancelBox!.y).toBeLessThan(removeBox!.y);
  expect(await confirmation.getByRole("button").allTextContents()).toEqual(["Cancel", "Remove"]);
}

async function clickNativeMenuItem(app: ElectronApplication, id: string): Promise<void> {
  await app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId);
    if (!item) {
      throw new Error(`Native menu item ${itemId} was not found.`);
    }
    item.click();
  }, id);
}

async function nativeMenuItemEnabled(
  app: ElectronApplication,
  id: string,
): Promise<boolean | undefined> {
  return app.evaluate(
    ({ Menu }, itemId) => Menu.getApplicationMenu()?.getMenuItemById(itemId)?.enabled,
    id,
  );
}
