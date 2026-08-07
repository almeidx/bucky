import { expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("creates blank tabs from every desktop entry point and keeps overflow reachable", async () => {
  const { app, close } = await launchBuckyE2eApp();
  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 960, height: 640 });
    await expect(page.getByText("manifest.json").first()).toBeVisible();

    const newTabButton = page.getByRole("button", { exact: true, name: "New tab" });
    const primaryModifier = process.platform === "darwin" ? "Meta" : "Control";
    await expect(newTabButton).toHaveAttribute("aria-keyshortcuts", `${primaryModifier}+T`);
    await newTabButton.click();
    await expectBlankTab(page, 1);

    await page.keyboard.press(`${primaryModifier}+K`);
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await expect(palette).toBeVisible();
    await palette.getByText("New Tab", { exact: true }).click();
    await expectBlankTab(page, 2);

    await clickNativeNewTab(app, true);
    await expectBlankTab(page, 3);

    await clickNativeNewTab(app);
    await expectBlankTab(page, 4);

    for (let ordinal = 5; ordinal <= 10; ordinal += 1) {
      await clickNativeNewTab(app);
      await expectBlankTab(page, ordinal);
    }

    const activeTab = blankTab(page, 10);
    const tabList = page.getByRole("tablist");
    const tabScrollArea = tabList.locator("xpath=ancestor::*[@data-slot='scroll-area'][1]");
    const tabViewport = tabScrollArea.locator('[data-slot="scroll-area-viewport"]');
    await expect(activeTab).toBeInViewport();
    await expect(newTabButton).toBeVisible();
    await expect
      .poll(() => tabViewport.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
  } finally {
    await close();
  }
});

async function clickNativeNewTab(
  app: ElectronApplication,
  triggeredByAccelerator = false,
): Promise<void> {
  await app.evaluate(({ Menu }, acceleratorTriggered) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById("native-menu-file-new-tab");
    if (!item) {
      throw new Error("The File > New Tab menu item is unavailable.");
    }
    item.click(item, undefined, { triggeredByAccelerator: acceleratorTriggered } as never);
  }, triggeredByAccelerator);
}

async function expectBlankTab(page: Page, ordinal: number): Promise<void> {
  const tab = blankTab(page, ordinal);
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(tab).toBeFocused();
  await expect(
    page.locator('[data-slot="empty-title"]').filter({ hasText: /^Choose a connection\.$/ }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Path or S3 URI" })).toHaveValue("");
  await expect(page.getByRole("button", { exact: true, name: "Back" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
}

function blankTab(page: Page, ordinal: number) {
  const label = ordinal === 1 ? "New tab" : `New tab (${ordinal})`;
  return page.getByRole("tab", { name: `Activate tab ${label}` });
}
