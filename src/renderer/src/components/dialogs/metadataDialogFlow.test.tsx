/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("metadata dialog flow", () => {
  installAppTestHooks();

  it("edits tags and metadata from inspector dialogs", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Edit tags");
    expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
    expect(screen.getByText(/does not rewrite the object or change the ETag/u)).toBeInTheDocument();
    await user.clear(await screen.findByRole("textbox", { name: "Tags" }));
    await user.type(screen.getByRole("textbox", { name: "Tags" }), "env=stage\nteam=platform");
    await user.click(screen.getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: { env: "stage", team: "platform" },
      }),
    );

    await chooseInspectorAction(user, "Rewrite metadata");
    expect(await screen.findByText(/no in-place API/u)).toBeInTheDocument();
    expect(screen.getByText(/CopyObject and MetadataDirective=REPLACE/u)).toBeInTheDocument();
    expect(screen.getByText(/creates a new version on versioned buckets/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Content type"));
    await user.type(screen.getByLabelText("Content type"), "application/vnd.bucky+json");
    await user.type(
      screen.getByLabelText("Content disposition"),
      'attachment; filename="manifest.json"',
    );
    await user.type(screen.getByLabelText("Content encoding"), "gzip");
    await user.type(screen.getByLabelText("Cache control"), "max-age=3600");
    await user.clear(screen.getByLabelText("User metadata"));
    await user.type(screen.getByLabelText("User metadata"), "x-amz-meta-owner=ops");
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));

    await waitFor(() =>
      expect(api.startMetadataRewrite).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        storageClass: "Standard",
        contentType: "application/vnd.bucky+json",
        contentDisposition: 'attachment; filename="manifest.json"',
        contentEncoding: "gzip",
        cacheControl: "max-age=3600",
        userMetadata: { owner: "ops" },
      }),
    );
  }, 10_000);

  it("omits storage class from metadata rewrites when object details omit it", async () => {
    const { api } = await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          contentType: "application/json",
          contentDisposition: "",
          contentEncoding: "",
          cacheControl: "",
          metadata: { owner: "ops" },
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Rewrite metadata");
    fireEvent.change(await screen.findByLabelText("Content type"), {
      target: { value: "application/octet-stream" },
    });
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));

    await waitFor(() => expect(api.startMetadataRewrite).toHaveBeenCalledOnce());
    expect(vi.mocked(api.startMetadataRewrite).mock.lastCall?.[0]).toEqual({
      connectionId,
      bucket: "example-backups",
      key: "manifest.json",
      contentType: "application/octet-stream",
      contentDisposition: undefined,
      contentEncoding: undefined,
      cacheControl: undefined,
      userMetadata: { owner: "ops" },
    });
  });
});
