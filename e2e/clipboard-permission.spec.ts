import { expect, test } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("copies selected S3 URIs through the renderer clipboard permission", async () => {
  const { app, close } = await launchBuckyE2eApp();
  const previousClipboard = await app.evaluate(({ clipboard }) => clipboard.readText());

  try {
    const page = await app.firstWindow();
    const manifestObjectRow = page.locator(".object-table").getByText("manifest.json").first();
    await expect(manifestObjectRow).toBeVisible();

    await manifestObjectRow.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Copy S3 URIs" }).click();

    await expect(page.getByText("Selected S3 URIs copied")).toBeVisible();
    await expect
      .poll(() => app.evaluate(({ clipboard }) => clipboard.readText()))
      .toBe("s3://example-backups/manifest.json");
  } finally {
    await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), previousClipboard);
    await close();
  }
});
