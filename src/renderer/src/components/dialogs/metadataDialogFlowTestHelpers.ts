import { screen } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { HeadObjectDetails } from "../../../../shared/types.js";
import {
  chooseInspectorAction,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

export async function openMetadataValidationDialog(options: { api?: Partial<BuckyApi> } = {}) {
  const { api } = await renderWithMockApi({ api: options.api });
  const user = userEvent.setup();
  await selectManifest(user);

  await chooseInspectorAction(user, "Rewrite metadata");

  return { api, user };
}

export async function expectMetadataRewriteBlocked(options: {
  api: BuckyApi;
  user: UserEvent;
  warning: RegExp | string;
}): Promise<void> {
  expect(await screen.findByText(options.warning)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Rewrite metadata" })).toBeDisabled();

  await options.user.click(screen.getByRole("button", { name: "Rewrite metadata" }));

  expect(options.api.startMetadataRewrite).not.toHaveBeenCalled();
}

export function metadataObjectDetails(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
  return {
    bucket: "example-backups",
    key: "manifest.json",
    escapedKey: "manifest.json",
    s3Uri: "s3://example-backups/manifest.json",
    size: 3481,
    lastModified: "2026-06-05T03:15:00.000Z",
    etag: "3fb17d47-1",
    storageClass: "Standard",
    contentType: "application/json",
    contentDisposition: "",
    contentEncoding: "",
    cacheControl: "",
    metadata: { owner: "ops" },
    detectedRegion: "us-east-1",
    ...patch,
  };
}
