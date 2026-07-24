import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";

export const manualBucketDialogName = "Manual Bucket";
export const manualBucketHeadingName = "Manual Bucket";
export const manualBucketInputName = "Manual bucket name";

export async function openManualBucketDialog(user: UserEvent): Promise<HTMLElement> {
  await chooseSidebarBucketAction(user, "Add manual bucket");
  return screen.findByRole("dialog", { name: manualBucketDialogName });
}

export async function fillManualBucketName(
  user: UserEvent,
  bucketName: string,
): Promise<HTMLElement> {
  const dialog = await openManualBucketDialog(user);
  await user.type(within(dialog).getByLabelText(manualBucketInputName), bucketName);
  return dialog;
}
