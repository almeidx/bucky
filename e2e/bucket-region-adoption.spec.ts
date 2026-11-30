import { expect } from "@playwright/test";
import { e2eLongBucketName, e2eManifestKey } from "../src/preload/e2eMockFixtures.js";
import { test } from "./launch.js";
import { expectDialogWithinViewport } from "./workspace.js";

test("returns direct-jump focus after canceling a long-bucket region prompt", async ({ launchBucky }) => {
	const detectedRegion = "eu-west-1-custom-partition-region-with-a-long-suffix";
	const path = `s3://${e2eLongBucketName}/archive/report.csv`;
	const { page } = await launchBucky({
		BUCKY_E2E_DETECTED_REGION: detectedRegion,
		BUCKY_E2E_DIRECT_JUMP_REGION_MISMATCH_ONCE: "1",
	});
	await page.setViewportSize({ width: 375, height: 700 });
	const pathInput = page.getByLabel("Path or S3 URI");
	await expect(page.getByText(e2eManifestKey)).toBeVisible();
	await pathInput.fill(path);
	await pathInput.press("Enter");

	const dialog = page.getByRole("alertdialog", { name: "Use Detected Region?" });
	await expect(dialog).toContainText(e2eLongBucketName);
	await expect(dialog).toContainText(detectedRegion);
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
	await expectDialogWithinViewport(dialog, 375, 700);
	await page.keyboard.press("Escape");

	await expect(dialog).toHaveCount(0);
	await expect(pathInput).toBeFocused();
	await expect(pathInput).toHaveValue(path);
});

test("keeps pending adoption modal and makes a save failure retryable", async ({ launchBucky }) => {
	const detectedRegion = "eu-west-1-custom-partition-region-with-a-long-suffix";
	const { page } = await launchBucky({
		BUCKY_E2E_DETECTED_REGION: detectedRegion,
		BUCKY_E2E_REGION_MISMATCH_ONCE: "1",
		BUCKY_E2E_REGION_SAVE_DELAY_MS: "300",
		BUCKY_E2E_REGION_SAVE_FAILURE_ONCE: "1",
	});
	await page.setViewportSize({ width: 375, height: 700 });
	const dialog = page.getByRole("alertdialog", { name: "Use Detected Region?" });
	await expect(dialog).toContainText(detectedRegion);
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
	await expectDialogWithinViewport(dialog, 375, 700);
	await dialog.getByRole("button", { name: "Save and Retry" }).click();

	const pending = dialog.getByRole("button", { name: "Saving and Retrying" });
	await expect(pending).toBeDisabled();
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
	await page.keyboard.press("Escape");
	await expect(dialog).toBeVisible();

	const failure = dialog.getByRole("alert", { name: "Action failed" });
	await expect(failure).toContainText("Config store unavailable.");
	const retry = dialog.getByRole("button", { name: "Try Again" });
	await expect(retry).toBeFocused();
	await retry.click();

	await expect(dialog).toHaveCount(0);
	await expect(page.getByText(e2eManifestKey)).toBeVisible();
	await expect(page.getByLabel("Path or S3 URI")).toBeFocused();
});
