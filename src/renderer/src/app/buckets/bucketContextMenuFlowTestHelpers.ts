import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";

export const bucketContextMenuName = "Bucket actions";

type BucketContextMenuPoint = {
  clientX: number;
  clientY: number;
};

export async function openBucketContextMenu(
  bucketName = "example-backups",
  point: BucketContextMenuPoint = { clientX: 96, clientY: 180 },
): Promise<HTMLElement> {
  fireEvent.contextMenu(await screen.findByLabelText(`Open bucket ${bucketName}`), point);

  return screen.findByRole("menu", { name: bucketContextMenuName });
}

export function queryBucketContextMenu(): HTMLElement | null {
  return screen.queryByRole("menu", { name: bucketContextMenuName });
}

export async function waitForBucketContextMenuClosed(): Promise<void> {
  await waitFor(() => expect(queryBucketContextMenu()).toBeNull());
}
