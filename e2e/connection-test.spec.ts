import { expect, test, type Locator } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("keeps connection-test feedback and focus visible across responsive layouts", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByText("manifest.json").first().waitFor();

    await page.getByRole("button", { name: "Edit active connection" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Connection" });
    await expect(dialog.getByLabel("Display name")).toBeFocused();

    const testConnection = dialog.getByRole("button", { name: "Test connection" });
    await testConnection.click();

    const result = dialog.getByRole("status").filter({ hasText: "Connection verified" });
    await expect(result).toContainText("Connection verified");
    await expect(result).toContainText("Saved settings checked 2026-06-06 00:00:00 UTC");
    await expect(testConnection).toBeFocused();
    await expectValidationAboveFooter(dialog, result);
    await expect
      .poll(() =>
        dialog.evaluate((element) => {
          const viewport = element.querySelector('[data-slot="scroll-area-viewport"]');
          const validation = element.querySelector('[data-slot="alert"]');
          return Boolean(viewport && validation && !viewport.contains(validation));
        }),
      )
      .toBe(true);

    await dialog.getByLabel("Display name").fill("AWS Work");
    await expect(dialog.getByText("Unsaved edits")).toBeVisible();

    await page.setViewportSize({ width: 375, height: 700 });
    await expectValidationAboveFooter(dialog, result);

    const cancel = dialog.getByRole("button", { name: "Discard edits" });
    const remove = dialog.getByRole("button", { name: "Remove connection" });
    const save = dialog.getByRole("button", { name: "Save connection" });
    const actionWidths = await Promise.all(
      [cancel, testConnection, remove, save].map(
        async (action) => (await action.boundingBox())?.width,
      ),
    );
    expect(actionWidths.every((width) => width !== undefined && width >= 300)).toBe(true);

    await cancel.focus();
    await page.keyboard.press("Tab");
    await expect(testConnection).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(remove).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(save).toBeFocused();

    await page.setViewportSize({ width: 720, height: 820 });
    await expectValidationAboveFooter(dialog, result);

    await page.setViewportSize({ width: 375, height: 700 });
    const feedbackRegion = dialog.getByRole("region", { name: "Connection test feedback" });
    const feedbackScrollTarget = dialog.getByRole("group", {
      name: "Scrollable connection test feedback",
    });
    const feedbackViewport = feedbackRegion.locator('[data-slot="scroll-area-viewport"]');
    await result.evaluate((element) => {
      const description = element.querySelector('[data-slot="alert-description"]');
      description?.append(
        Object.assign(document.createElement("span"), {
          textContent: ` ${"Long provider validation detail. ".repeat(40)}`,
        }),
      );
    });
    await expect
      .poll(() =>
        feedbackViewport.evaluate((element) => element.scrollHeight > element.clientHeight),
      )
      .toBe(true);
    await feedbackScrollTarget.focus();
    await page.keyboard.press("PageDown");
    await expect
      .poll(() => feedbackViewport.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
  } finally {
    await close();
  }
});

async function expectValidationAboveFooter(dialog: Locator, result: Locator): Promise<void> {
  await expect(result).toBeInViewport();
  await expect
    .poll(async () => {
      const [dialogBounds, headerBounds, resultBounds, footerBounds, formScrollTop] =
        await Promise.all([
          dialog.boundingBox(),
          dialog.locator('[data-slot="dialog-header"]').boundingBox(),
          result.boundingBox(),
          dialog.locator('[data-slot="dialog-footer"]').boundingBox(),
          dialog.locator("form").evaluate((element) => element.scrollTop),
        ]);
      if (!dialogBounds || !headerBounds || !resultBounds || !footerBounds) {
        return false;
      }
      return (
        formScrollTop === 0 &&
        headerBounds.y >= dialogBounds.y &&
        resultBounds.y >= dialogBounds.y &&
        resultBounds.y + resultBounds.height <= footerBounds.y &&
        resultBounds.y + resultBounds.height <= dialogBounds.y + dialogBounds.height
      );
    })
    .toBe(true);
}
