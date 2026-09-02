import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { ConflictPolicy } from "../../../../shared/types.js";
import { connectionId, nextTick, selectManifest } from "../../test/appTestHarness.js";

export const downloadDialogName = "Download";

export async function expectNoUnhandledRejection(run: () => Promise<void>): Promise<void> {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await run();
    await nextTick();
    expect(unhandled).toEqual([]);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
}

export async function openManifestDownloadDialog(user: UserEvent): Promise<HTMLElement> {
  await selectManifest(user);
  await user.click(screen.getByLabelText("Download"));
  return screen.findByRole("dialog", { name: downloadDialogName });
}

export async function chooseDownloadDestination(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole("button", { name: "Browse" }));
}

export async function chooseExactDownloadFile(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole("button", { name: "Save as file" }));
}

export async function submitDownload(user: UserEvent): Promise<void> {
  await user.click(screen.getByLabelText("Start download"));
}

export async function expectManifestDownloadStarted(
  api: BuckyApi,
  {
    conflictPolicy,
    destination,
  }: {
    conflictPolicy: ConflictPolicy;
    destination: string;
  },
): Promise<void> {
  await waitFor(() =>
    expect(api.startDownload).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      keys: ["manifest.json"],
      prefixes: [],
      destination,
      destinationKind: "directory",
      pathLayout: "selection",
      conflictPolicy,
    }),
  );
}

export async function expectManifestFileDownloadStarted(
  api: BuckyApi,
  destination: string,
): Promise<void> {
  await waitFor(() =>
    expect(api.startDownload).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      keys: ["manifest.json"],
      prefixes: [],
      destination,
      destinationKind: "file",
      pathLayout: "selection",
      conflictPolicy: "rename",
    }),
  );
}
