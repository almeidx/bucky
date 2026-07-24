import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";

export async function saveAndOpenManualBucket(user: UserEvent, bucketName: string): Promise<void> {
  await fillManualBucketDialog(user, bucketName);
  await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));
}

export async function saveManualBucket(user: UserEvent, bucketName: string): Promise<void> {
  await fillManualBucketDialog(user, bucketName);
  await user.click(screen.getByRole("button", { name: "Save manual bucket" }));
}

async function fillManualBucketDialog(user: UserEvent, bucketName: string): Promise<void> {
  await chooseSidebarBucketAction(user, "Add manual bucket");
  await user.type(screen.getByLabelText("Manual bucket name"), bucketName);
}
