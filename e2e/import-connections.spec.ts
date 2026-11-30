import { expect, type Locator } from "@playwright/test";
import { e2eImportProfileNames } from "../src/preload/e2eMockFixtures.js";
import { test } from "./launch.js";
import { expectNoHorizontalOverflow } from "./workspace.js";

const importFixture = {
	BUCKY_E2E_EMPTY_SHELL: "1",
	BUCKY_E2E_IMPORT_PROFILES: "1",
};

test("imports a selected masked profile with pending lockout, completion, and focus", async ({ launchBucky }) => {
	const { page } = await launchBucky({
		...importFixture,
		BUCKY_E2E_IMPORT_DELAY_MS: "700",
	});
	await page.setViewportSize({ width: 1280, height: 900 });
	const opener = page.getByRole("button", { name: "Import connections" });
	await opener.click();

	const dialog = page.getByRole("dialog", { name: "Import Connections" });
	const awsProfile = dialog.getByRole("button", {
		name: `Select ${e2eImportProfileNames.aws} from AWS CLI, AWS S3`,
	});
	const rcloneProfile = dialog.getByRole("button", {
		name: `Select ${e2eImportProfileNames.rclone} from rclone, MinIO / custom`,
	});
	const unavailableProfile = dialog.getByRole("button", {
		name: `Select ${e2eImportProfileNames.unavailable} from rclone, Cloudflare R2`,
	});

	await expect(dialog).toBeVisible();
	await expect(dialog).toHaveAccessibleDescription(
		"Select one detected profile and review its security requirements before import.",
	);
	await expect(dialog.getByText("3 profiles found.")).toBeVisible();
	await expect(dialog.getByText("AWS CLI available")).toBeVisible();
	await expect(dialog.getByText("rclone available")).toBeVisible();
	await expect(awsProfile).toHaveAttribute("aria-pressed", "true");
	await expect(awsProfile).toBeFocused();
	await expect(rcloneProfile).toContainText("Access key MINI...PORT");
	await expect(unavailableProfile).toBeDisabled();
	await expect(unavailableProfile).toContainText("The profile has no readable secret key.");
	await expectRawImportMaterialHidden(dialog);

	await rcloneProfile.click();
	await expect(rcloneProfile).toHaveAttribute("aria-pressed", "true");
	await awsProfile.click();
	await expect(awsProfile).toHaveAttribute("aria-pressed", "true");

	for (const viewport of [
		{ width: 560, height: 760 },
		{ width: 375, height: 700 },
	]) {
		await page.setViewportSize(viewport);
		await expectNoHorizontalOverflow(dialog);
		await expect(dialog.getByRole("button", { name: "Cancel" })).toBeInViewport();
		await expect(
			dialog.getByRole("button", {
				name: `Import selected: ${e2eImportProfileNames.aws} from AWS CLI`,
			}),
		).toBeInViewport();
	}

	await dialog
		.getByRole("button", {
			name: `Import selected: ${e2eImportProfileNames.aws} from AWS CLI`,
		})
		.click();

	const surface = dialog.locator("#connection-import-dialog");
	await expect(surface).toHaveAttribute("aria-busy", "true");
	await expect(dialog.getByRole("button", { name: "Scan again" })).toBeDisabled();
	await expect(awsProfile).toBeDisabled();
	await expect(rcloneProfile).toBeDisabled();
	await expect(unavailableProfile).toBeDisabled();
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
	await expect(
		dialog.getByRole("button", {
			name: `Importing: ${e2eImportProfileNames.aws} from AWS CLI`,
		}),
	).toBeDisabled();
	await expect(dialog.locator('[data-slot="spinner"]')).toHaveCount(1);

	await page.keyboard.press("Escape");
	await expect(dialog).toBeVisible();

	await expect(dialog).toHaveCount(0);
	await expect(page.getByText(`Imported ${e2eImportProfileNames.aws}`)).toBeVisible();
	await expect(page.getByText("Source: AWS CLI.")).toBeVisible();
	await expect(page.getByRole("button", { name: "Toggle Sidebar" })).toBeFocused();
});

test("keeps HTTP risk review focused and limits its preview to the origin", async ({ launchBucky }) => {
	const { page } = await launchBucky(importFixture);
	await page.setViewportSize({ width: 375, height: 700 });
	await page.getByRole("button", { name: "Import connections" }).click();
	const dialog = page.getByRole("dialog", { name: "Import Connections" });
	const profile = dialog.getByRole("button", {
		name: `Select ${e2eImportProfileNames.rclone} from rclone, MinIO / custom`,
	});
	await profile.click();
	await dialog.getByRole("button", { name: `Import selected: ${e2eImportProfileNames.rclone} from rclone` }).click();

	await expect(dialog.getByText("Unencrypted HTTP connection")).toBeVisible();
	await expect(dialog.getByText("http://127.0.0.1:9000")).toBeVisible();
	await expectRawImportMaterialHidden(dialog);
	const accept = dialog.getByRole("button", {
		name: `Accept HTTP risk and import: ${e2eImportProfileNames.rclone} from rclone`,
	});
	await expect(accept).toBeFocused();
	await expect(accept).toBeInViewport();

	await dialog.getByRole("button", { name: "Review profiles" }).click();
	await expect(profile).toBeFocused();
	await dialog.getByRole("button", { name: `Import selected: ${e2eImportProfileNames.rclone} from rclone` }).click();
	await dialog
		.getByRole("button", {
			name: `Accept HTTP risk and import: ${e2eImportProfileNames.rclone} from rclone`,
		})
		.click();

	await expect(dialog).toHaveCount(0);
	await expect(page.getByText("Source: rclone.")).toBeVisible();
	await expect(page.getByRole("button", { name: "Toggle Sidebar" })).toBeFocused();
});

test("recovers from scan failure without announcing an empty result", async ({ launchBucky }) => {
	const { page } = await launchBucky({
		...importFixture,
		BUCKY_E2E_IMPORT_SCAN_FAILURE_ONCE: "1",
	});
	await page.getByRole("button", { name: "Import connections" }).click();
	const dialog = page.getByRole("dialog", { name: "Import Connections" });
	const retry = dialog.getByRole("button", { name: "Retry scan" });

	await expect(dialog.getByText("Couldn’t scan profiles")).toBeVisible();
	await expect(dialog.getByText(/profile file could not be read/u)).toBeVisible();
	await expect(dialog.getByText("No importable profiles found")).toHaveCount(0);
	await expect(retry).toBeFocused();

	await retry.click();

	await expect(dialog.getByText("3 profiles found.")).toBeVisible();
	await expect(dialog.getByRole("button", { name: "Scan again" })).toBeFocused();
	await expect(dialog.getByText("Couldn’t scan profiles")).toHaveCount(0);
});

test("gates known plaintext storage before importing", async ({ launchBucky }) => {
	const { page } = await launchBucky({
		...importFixture,
		BUCKY_E2E_KEYRING_UNAVAILABLE: "1",
	});
	await page.getByRole("button", { name: "Import connections" }).click();
	const dialog = page.getByRole("dialog", { name: "Import Connections" });
	await dialog
		.getByRole("button", {
			name: `Import selected: ${e2eImportProfileNames.aws} from AWS CLI`,
		})
		.click();

	await expect(dialog.getByText("Plaintext credential storage")).toBeVisible();
	await expect(dialog.getByText(/plaintext config file/u)).toBeVisible();
	const accept = dialog.getByRole("button", {
		name: `Allow plaintext and import: ${e2eImportProfileNames.aws} from AWS CLI`,
	});
	await expect(accept).toBeFocused();
	await accept.click();

	await expect(dialog).toHaveCount(0);
	await expect(page.getByText(`Imported ${e2eImportProfileNames.aws}`)).toBeVisible();
});

async function expectRawImportMaterialHidden(dialog: Locator): Promise<void> {
	for (const rawMaterial of [
		"RAW_AWS_PATH",
		"RAW_AWS_QUERY",
		"RAW_AWS_FRAGMENT",
		"RAW_RCLONE_PATH",
		"RAW_RCLONE_QUERY",
		"RAW_E2E_SECRET",
	]) {
		await expect(dialog.getByText(rawMaterial, { exact: false })).toHaveCount(0);
	}
}
