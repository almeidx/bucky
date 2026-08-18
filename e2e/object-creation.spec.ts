import { expect, test, type Locator, type Page } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("creates safe folders and text files from blank space and responsive toolbar actions", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });
    const objectList = page.getByRole("grid", { name: "Object list" });
    await expect(objectList).toBeVisible();

    await objectList.focus();
    await openBlankWorkspaceMenu(page);
    const dismissibleWorkspaceMenu = page.getByRole("menu", {
      name: "Empty file list actions",
    });
    const dismissibleNewFolder = dismissibleWorkspaceMenu.getByRole("menuitem", {
      name: "New Folder",
    });
    await dismissibleNewFolder.focus();
    await expect(dismissibleNewFolder).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dismissibleWorkspaceMenu).toHaveCount(0);
    await expect(objectList).toBeFocused();

    await openBlankWorkspaceMenu(page);
    const workspaceMenu = page.getByRole("menu", { name: "Empty file list actions" });
    await expect(workspaceMenu.getByRole("menuitem", { name: "New Folder" })).toBeVisible();
    await expect(workspaceMenu.getByRole("menuitem", { name: "New Text File" })).toBeVisible();
    await expect(workspaceMenu.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
    await workspaceMenu.getByRole("menuitem", { name: "New Folder" }).click();

    const folderDialog = page.getByRole("dialog", { name: "New Folder" });
    const folderName = folderDialog.getByLabel("Folder name");
    await expect(folderName).toBeFocused();
    await folderName.fill("nested/name");
    await expect(folderDialog.getByRole("alert")).toContainText("Names cannot contain a slash");
    await expect(folderDialog.getByRole("button", { name: "New Folder" })).toBeDisabled();
    await folderName.fill("project-notes");
    await folderDialog.getByRole("button", { name: "New Folder" }).click();

    const folderRow = objectRowForText(page, "project-notes");
    await expect(folderDialog).toHaveCount(0);
    await expect(folderRow).toBeVisible();
    await expect(page.getByText("Created folder “project-notes”.")).toBeVisible();
    await folderRow.dblclick();
    await expect(page.getByRole("textbox", { name: "Path or S3 URI" })).toHaveValue(
      "project-notes/",
    );

    await page.getByRole("button", { exact: true, name: "Back" }).click();
    await expect(page.getByRole("textbox", { name: "Path or S3 URI" })).toHaveValue("");

    await page.getByRole("button", { name: "New Text File" }).click();
    const duplicateDialog = page.getByRole("dialog", { name: "New Text File" });
    await duplicateDialog.getByLabel("File name").fill("manifest.json");
    await duplicateDialog.getByRole("button", { name: "New Text File" }).click();
    await expect(duplicateDialog.getByRole("alert")).toContainText(
      "A file named “manifest.json” already exists",
    );
    await expect(page.locator("tr[data-object-row]", { hasText: "manifest.json" })).toHaveCount(1);
    await duplicateDialog.getByRole("button", { name: "Cancel" }).click();

    const manifestRow = objectRowForText(page, "manifest.json");
    await manifestRow.click({ button: "right" });
    const selectionMenu = page.getByRole("menu", { name: "Selection actions" });
    await expect(selectionMenu.getByRole("menuitem", { name: "Delete" })).toBeVisible();
    await expect(selectionMenu.getByRole("menuitem", { name: "New Folder" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(objectList).toBeFocused();

    await page.setViewportSize({ width: 820, height: 640 });
    const compactTrigger = page.getByRole("button", { name: "More workspace actions" });
    await compactTrigger.click();
    await page.getByRole("menuitem", { name: "New Text File" }).click();
    const fileDialog = page.getByRole("dialog", { name: "New Text File" });
    await expect(fileDialog.getByLabel("File name")).toBeFocused();
    await fileDialog.getByLabel("File name").fill("scratch.txt");
    await fileDialog.getByRole("button", { name: "New Text File" }).click();

    await expect(fileDialog).toHaveCount(0);
    await expect(objectRowForText(page, "scratch.txt")).toBeVisible();
    await expect(page.getByText("Created file “scratch.txt”.")).toBeVisible();
  } finally {
    await close();
  }
});

async function openBlankWorkspaceMenu(page: Page): Promise<void> {
  await page.locator('[data-slot="object-table-scroll"]').evaluate((element) => {
    element.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 480,
        clientY: 720,
      }),
    );
  });
}

function objectRowForText(page: Page, text: string): Locator {
  return page.locator("tr[data-object-row]", { hasText: text });
}
