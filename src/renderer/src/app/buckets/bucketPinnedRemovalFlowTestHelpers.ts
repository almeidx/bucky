import { fireEvent, screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import type { AppState } from "../../../../shared/types.js";
import { makeSnapshot, makeState } from "../../test/appTestHarness.js";

export const missingPinnedBucketName = "missing-archive";

export function connectionWithMissingPinnedBucket(state: AppState = makeState()) {
  const connection = makeSnapshot(state).config.connections[0]!;
  return {
    ...connection,
    pinnedBuckets: ["example-backups", missingPinnedBucketName],
  };
}

export function missingPinnedBucketList() {
  return [
    { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    {
      name: missingPinnedBucketName,
      status: "error" as const,
      manuallyPinned: true,
      error: {
        category: "not-found" as const,
        title: "Bucket not found",
        message: "Bucket missing-archive was not found.",
        hint: "Remove the pin or check the bucket name.",
      },
    },
  ];
}

export async function openPinnedRemovalDialog(user: UserEvent): Promise<HTMLElement> {
  fireEvent.contextMenu(await screen.findByLabelText(`Open bucket ${missingPinnedBucketName}`), {
    clientX: 96,
    clientY: 220,
  });

  const menu = await screen.findByRole("menu", { name: "Bucket actions" });
  await user.click(within(menu).getByRole("menuitem", { name: "Remove Pinned Bucket" }));

  return screen.findByRole("dialog", { name: "Remove Pinned Bucket dialog" });
}

export async function typePinnedRemovalConfirmation(
  user: UserEvent,
  dialog: HTMLElement,
  bucketName = missingPinnedBucketName,
): Promise<void> {
  await user.type(within(dialog).getByLabelText("Typed bucket delete confirmation"), bucketName);
}

export async function confirmPinnedRemoval(user: UserEvent, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByRole("button", { name: "Confirm remove pinned bucket" }));
}
