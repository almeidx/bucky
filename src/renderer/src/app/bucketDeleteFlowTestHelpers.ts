import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { openBucketContextMenu } from "./bucketContextMenuFlowTestHelpers.js";

export { openBucketContextMenu };

export async function chooseBucketDeleteMenuItem(
  user: UserEvent,
  menu: HTMLElement,
): Promise<void> {
  await user.click(within(menu).getByRole("menuitem", { name: "Delete Bucket" }));
}

export async function openBucketDeleteDialog(
  user: UserEvent,
  bucketName = "example-backups",
): Promise<HTMLElement> {
  await chooseBucketDeleteMenuItem(user, await openBucketContextMenu(bucketName));

  return screen.findByRole("dialog", { name: "Delete Bucket dialog" });
}

export async function typeBucketDeleteConfirmation(
  user: UserEvent,
  dialog: HTMLElement,
  bucketName = "example-backups",
): Promise<void> {
  await user.type(within(dialog).getByLabelText("Typed bucket delete confirmation"), bucketName);
}

export async function confirmBucketDelete(user: UserEvent, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByRole("button", { name: "Confirm delete bucket" }));
}
