import { expect, type Locator } from "@playwright/test";
import { e2eBucket, e2eManifestKey } from "../src/preload/e2eMockFixtures.js";
import { exerciseOverlayScenario } from "./appSmokeOverlayScenario.js";
import { exerciseShellScenario } from "./appSmokeShellScenario.js";
import { test } from "./launch.js";
import { expectNoHorizontalOverflow, inspectorPanel, manifestRow } from "./workspace.js";

test("boots the Electron explorer shell with the preload bridge and renderer", async ({ launchBucky }) => {
	const { page } = await launchBucky();
	await page.setViewportSize({ width: 1580, height: 1045 });
	await expect(page).toHaveTitle("Bucky");

	await exerciseShellScenario(page);

	const inspector = inspectorPanel(page);
	const objectList = page.getByLabel("Object list");
	const manifestObjectRow = manifestRow(page);
	await objectList.focus();
	await page.keyboard.press("F2");
	const renameDialog = page.getByRole("dialog", { name: "Rename File" });
	await expect(renameDialog.getByRole("heading", { exact: true, name: "Rename File" })).toBeVisible();
	await expect(renameDialog.getByText("Current key → new key")).toBeVisible();
	const renameName = renameDialog.getByLabel("New name");
	const renameCancel = renameDialog.getByRole("button", { exact: true, name: "Cancel" });
	await expect(renameName).toHaveValue(e2eManifestKey);
	await expect(renameName).toBeFocused();
	await page.keyboard.press("Shift+Tab");
	await expect(renameCancel).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(renameName).toBeFocused();
	await expect(renameDialog.getByLabel("Rename file")).toBeDisabled();
	await renameName.fill("renamed.json");
	await renameDialog.getByRole("button", { name: "Replace existing" }).click();
	await expect(renameDialog.getByRole("button", { name: "Replace existing" })).toHaveAttribute("aria-pressed", "true");
	await expect(renameDialog.getByRole("alert")).toContainText("Overwrite replaces any object already at the new key.");
	await expect(renameDialog.getByText("renamed.json", { exact: true })).toBeVisible();
	await expectRenameFileDialogLayout(renameDialog);
	await page.setViewportSize({ width: 560, height: 760 });
	await expectRenameFileDialogLayout(renameDialog);
	await page.setViewportSize({ width: 1580, height: 1045 });
	await page.keyboard.press("Escape");
	await expect(renameDialog).toHaveCount(0);
	await expect(objectList).toBeFocused();

	await inspector.getByRole("button", { name: "More object actions" }).click();
	await page.getByRole("menuitem", { name: "Rewrite metadata" }).click();
	const metadataDialog = page.getByRole("dialog", { name: "Rewrite metadata" });
	await expect(metadataDialog.getByRole("heading", { exact: true, name: "Rewrite metadata" })).toBeVisible();
	await metadataDialog
		.getByRole("textbox", { name: "User metadata" })
		.fill("x-amz-meta-owner=ops\nx-amz-meta-env=stage");
	await expectMetadataRewriteDialogLayout(metadataDialog);
	await page.keyboard.press("Escape");
	await expect(metadataDialog).toHaveCount(0);

	await exerciseOverlayScenario(page);

	await manifestObjectRow.click();
	await objectList.focus();
	await page.keyboard.press("Control+K");
	await page.getByRole("combobox", { name: "Command palette" }).fill("presigned");
	await page
		.getByRole("listbox", { name: "Command results" })
		.getByRole("option", { name: "Create Presigned URL" })
		.click();
	const presignDialog = page.getByRole("dialog", { name: "Presigned GET" });
	await expect(presignDialog).toBeVisible();
	await expect(presignDialog.getByText(e2eBucket, { exact: true })).toBeVisible();
	await expect(presignDialog.getByText(e2eManifestKey, { exact: true })).toBeVisible();
	await presignDialog.getByLabel("Download filename").fill(e2eManifestKey);
	await presignDialog.getByLabel("Generate presigned URL").click();
	await expect(presignDialog.getByText("15 minutes (900 seconds)")).toBeVisible();
	await expect(presignDialog.getByRole("textbox", { name: "Presigned URL" })).toHaveValue(
		`https://signed.example.test/${e2eManifestKey}`,
	);
	await expect(presignDialog.getByLabel("Regenerate presigned URL")).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(presignDialog).toHaveCount(0);

	await page.keyboard.press("Control+L");
	await expect(page.getByLabel("Path or S3 URI")).toBeFocused();

	await manifestObjectRow.click();
	await objectList.focus();
	await page.keyboard.press("Control+K");
	await page.getByRole("combobox", { name: "Command palette" }).fill("download");
	await expect(page.getByRole("option", { name: "Download Selection" })).toBeVisible();
	await page.keyboard.press("Escape");

	await manifestObjectRow.click();
	await objectList.focus();
	await page.keyboard.press("Control+D");
	const downloadDialog = page.getByRole("dialog", { name: "Download" });
	await expect(downloadDialog.getByRole("heading", { exact: true, name: "Download" })).toBeVisible();
	await expect(downloadDialog.getByLabel("Start download")).toBeVisible();
	await downloadDialog.getByLabel("If a file already exists").selectOption("overwrite");
	await expect(downloadDialog.getByLabel("If a file already exists")).toHaveValue("overwrite");
	const alwaysAskBeforeDownloads = downloadDialog.getByRole("checkbox", {
		name: "Always ask before downloads",
	});
	await alwaysAskBeforeDownloads.check();
	await expect(alwaysAskBeforeDownloads).toBeChecked();
	await alwaysAskBeforeDownloads.uncheck();
	await expect(alwaysAskBeforeDownloads).not.toBeChecked();
	const rememberDefaultDownloadDirectory = downloadDialog.getByRole("checkbox", {
		name: "Remember as default download directory",
	});
	if ((await rememberDefaultDownloadDirectory.count()) > 0) {
		await rememberDefaultDownloadDirectory.check();
		await expect(rememberDefaultDownloadDirectory).toBeChecked();
		await rememberDefaultDownloadDirectory.uncheck();
		await expect(rememberDefaultDownloadDirectory).not.toBeChecked();
	}
	const downloadCheckboxCount = await downloadDialog.locator("[data-slot='checkbox']").count();
	expect(downloadCheckboxCount).toBeGreaterThanOrEqual(1);
	await downloadDialog.getByLabel("Start download").click();

	const downloadReport = page.getByRole("article", {
		name: "Download report 1 of 1, Queued",
	});
	await expect(downloadReport).toBeVisible();
	await expect(downloadReport).toContainText("1 item");
	const transferHeader = page
		.getByRole("button", { name: "Hide activity panel" })
		.locator("xpath=ancestor::*[@data-slot='card-header'][1]");
	await expect(transferHeader).toContainText("1 in progress");
	await expect(downloadReport).toContainText("Queued");
	const transferDrawer = page.locator(".transfer-drawer");
	await expect(transferDrawer).toBeVisible();
	await expectNoHorizontalOverflow(transferDrawer);
	await expect(page.locator("[data-slot='dialog-overlay']")).toHaveCount(0);

	const uploadReports = page.getByRole("article", { name: /^Upload report /u });
	await page.getByLabel("Upload files or folders").click();
	const pickerUploadDialog = page.getByRole("dialog", { name: "Upload" });
	await expect(pickerUploadDialog).toBeVisible();
	await expect(pickerUploadDialog.getByText(`/tmp/bucky-e2e-uploads/${e2eManifestKey}`)).toBeVisible();
	await expect(pickerUploadDialog.getByText("/tmp/bucky-e2e-uploads/site")).toBeVisible();
	await pickerUploadDialog.getByLabel("Remote conflict policy").selectOption("skip");
	await expect(pickerUploadDialog.getByLabel("Remote conflict policy")).toHaveValue("skip");
	await pickerUploadDialog.getByLabel("Start upload").click();
	await expect(uploadReports).toHaveCount(1);
	await expect(uploadReports.first()).toContainText("Queued");
	const pickerFolderRow = objectList
		.getByRole("rowheader", { exact: true, name: "site" })
		.locator("xpath=ancestor::tr[1]");
	await expect(pickerFolderRow).toBeVisible();
	await expect(pickerFolderRow.getByText("Prefix", { exact: true })).toBeVisible();

	const sidebar = page.locator(".sidebar");
	await sidebar.evaluate((element) => {
		const data = new DataTransfer();
		data.items.add(new File(["upload"], "drop-upload.txt"));
		data.items.add(new File(["nested"], "drop-folder"));
		element.dispatchEvent(
			new DragEvent("dragover", {
				bubbles: true,
				cancelable: true,
				dataTransfer: data,
			}),
		);
	});
	const dropHint = page.getByRole("status").filter({ hasText: "Drop files or folders to upload" });
	await expect(dropHint).toContainText("Drop files or folders to upload");
	await expect(dropHint).toBeVisible();
	await sidebar.evaluate((element) => {
		const uploadFile = new File(["upload"], "drop-upload.txt");
		const folderFile = new File(["nested"], "drop-folder");
		const dropEvent = new Event("drop", { bubbles: true, cancelable: true });
		Object.defineProperty(dropEvent, "dataTransfer", {
			value: {
				files: [uploadFile, folderFile],
				items: [
					{ kind: "file", getAsFile: () => uploadFile },
					{
						kind: "file",
						getAsFile: () => folderFile,
						buckyE2eUploadKind: "directory",
					},
				],
				types: ["Files"],
			},
		});
		element.dispatchEvent(dropEvent);
	});
	const uploadDialog = page.getByRole("dialog", { name: "Upload" });
	await expect(uploadDialog).toBeVisible();
	await expect(uploadDialog.getByText("drop-upload.txt", { exact: true })).toBeVisible();
	await expect(uploadDialog.getByText("drop-folder", { exact: true })).toBeVisible();
	await uploadDialog.getByLabel("Start upload").click();
	await expect(uploadReports).toHaveCount(2);
	await expect(uploadReports.first()).toContainText("Queued");
	const droppedFolderRow = objectList
		.getByRole("rowheader", { exact: true, name: "drop-folder" })
		.locator("xpath=ancestor::tr[1]");
	await expect(droppedFolderRow).toBeVisible();
	await expect(droppedFolderRow.getByText("Prefix", { exact: true })).toBeVisible();

	await objectList.getByText("configs", { exact: true }).click();
	await objectList.focus();
	await page.keyboard.press("Delete");
	const deleteDialog = page.getByRole("alertdialog", { name: "Delete" });
	await expect(deleteDialog).toBeVisible();
	await expect(deleteDialog.getByRole("button", { name: "Cancel delete" })).toBeFocused();
	await expect(deleteDialog.getByText(e2eBucket, { exact: true })).toBeVisible();
	await expect(deleteDialog.getByText("Prefix contents are discovered during execution.")).toBeVisible();
	await expect(deleteDialog.getByText("Prefix", { exact: true })).toBeVisible();
	await expect(deleteDialog.getByText("configs/", { exact: true })).toBeVisible();
	const deleteConfirmation = deleteDialog.getByLabel("Confirmation");
	await expect(deleteConfirmation).toHaveAttribute("aria-invalid", "false");
	await deleteConfirmation.fill("configs/");
	await deleteDialog.getByLabel("Confirm delete").click();
	await expect(deleteDialog).toHaveCount(0);
	await expect(objectList).toBeFocused();
	await expect(page.getByRole("article", { name: /^Delete report \d+ of \d+, Queued$/u })).toContainText("1 item");
});

async function expectRenameFileDialogLayout(dialog: Locator): Promise<void> {
	await expect(dialog).toBeVisible();
	const metrics = await dialog.evaluate((element) => {
		const summary = element.querySelector("[role='list']");
		const conflictPolicy = element.querySelector("[aria-labelledby='single-object-rename-conflict-policy-label']");
		if (!(summary instanceof HTMLElement) || !(conflictPolicy instanceof HTMLElement)) {
			throw new Error("Rename dialog should expose summary, input, conflict policy, and action.");
		}
		return {
			clientWidth: element.clientWidth,
			conflictPolicyScrollWidth: conflictPolicy.scrollWidth,
			conflictPolicyWidth: conflictPolicy.clientWidth,
			scrollWidth: element.scrollWidth,
			summaryScrollWidth: summary.scrollWidth,
			summaryWidth: summary.clientWidth,
		};
	});
	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
	expect(metrics.summaryScrollWidth).toBeLessThanOrEqual(metrics.summaryWidth + 1);
	expect(metrics.conflictPolicyScrollWidth).toBeLessThanOrEqual(metrics.conflictPolicyWidth + 1);
}

async function expectMetadataRewriteDialogLayout(dialog: Locator): Promise<void> {
	await expect(dialog).toBeVisible();
	const metrics = await dialog.evaluate((element) => {
		const textarea = element.querySelector("textarea");
		if (!(textarea instanceof HTMLElement)) {
			throw new Error("Metadata dialog should expose a textarea and rewrite action.");
		}
		return {
			clientHeight: element.clientHeight,
			clientWidth: element.clientWidth,
			inputCount: element.querySelectorAll("input").length,
			scrollHeight: element.scrollHeight,
			scrollWidth: element.scrollWidth,
			textareaHeight: Math.round(textarea.getBoundingClientRect().height),
			textareaScrollHeight: textarea.scrollHeight,
		};
	});
	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
	expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
	expect(metrics.inputCount).toBe(4);
	// Two metadata lines were typed in; the textarea must grow to hold them.
	expect(metrics.textareaScrollHeight).toBeLessThanOrEqual(metrics.textareaHeight + 8);
}
