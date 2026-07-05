import type { UserEvent } from "@testing-library/user-event";
import { openUploadDialog, startUploadFromDialog } from "./uploadFlowTestHelpers.js";

export async function queueUploadFromToolbar(user: UserEvent): Promise<void> {
  const dialog = await openUploadDialog(user);
  await startUploadFromDialog(user, dialog);
}
