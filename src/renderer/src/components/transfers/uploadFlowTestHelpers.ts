import { screen, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { renderWithMockApi } from "../../test/appTestHarness.js";

export const uploadDialogName = "Upload dialog";

export async function renderUploadReady(options: Parameters<typeof renderWithMockApi>[0] = {}) {
  const result = await renderWithMockApi(options);
  const user = userEvent.setup();
  await screen.findByRole("grid", { name: "Object list" });

  return { ...result, user };
}

export async function openUploadDialog(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByLabelText("Upload files or folders"));
  return screen.findByRole("dialog", { name: uploadDialogName });
}

export async function startUploadFromDialog(user: UserEvent, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByLabelText("Start upload"));
}
