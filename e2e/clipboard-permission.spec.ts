import { expect } from "@playwright/test";
import { e2eBucket, e2eManifestKey } from "../src/preload/e2eMockFixtures.js";
import { test } from "./launch.js";

test("copies selected S3 URIs through the renderer clipboard permission", async ({ launchBucky }) => {
	const { app, page } = await launchBucky();
	const previousClipboard = await app.evaluate(({ clipboard }) => clipboard.readText());

	try {
		const manifestObjectRow = page.locator(".object-table").getByText(e2eManifestKey).first();
		await expect(manifestObjectRow).toBeVisible();

		await manifestObjectRow.click({ button: "right" });
		await page.getByRole("menuitem", { name: "Copy S3 URIs" }).click();

		await expect(page.getByText("1 selected S3 URI copied")).toBeVisible();
		await expect
			.poll(() => app.evaluate(({ clipboard }) => clipboard.readText()))
			.toBe(`s3://${e2eBucket}/${e2eManifestKey}`);
	} finally {
		await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), previousClipboard);
	}
});
