import { expect, test } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("copies selected S3 URIs through the renderer clipboard permission", async () => {
  const { app, close } = await launchBuckyE2eApp();
  let previousClipboard: string | undefined;

  try {
    const page = await app.firstWindow();
    previousClipboard = await app.evaluate(({ clipboard }) => clipboard.readText());
    const manifestObjectRow = page.locator(".object-table").getByText("manifest.json").first();
    await expect(manifestObjectRow).toBeVisible();

    await manifestObjectRow.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Copy S3 URIs" }).click();

    await expect(page.getByText("1 selected S3 URI copied")).toBeVisible();
    await expect
      .poll(() => app.evaluate(({ clipboard }) => clipboard.readText()))
      .toBe("s3://example-backups/manifest.json");
  } finally {
    try {
      if (previousClipboard !== undefined) {
        await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), previousClipboard);
      }
    } finally {
      await close();
    }
  }
});
