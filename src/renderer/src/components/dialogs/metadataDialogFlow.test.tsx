/* @vitest-environment happy-dom */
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

  it("edits tags from the inspector dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Edit tags");
    expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
    expect(screen.getByText(/does not rewrite the object or change the ETag/u)).toBeInTheDocument();
    fireEvent.change(await screen.findByRole("textbox", { name: "Tags" }), {
      target: { value: "env=stage\nteam=platform" },
    });
    await user.click(screen.getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: { env: "stage", team: "platform" },
      }),
    );
  });

  it("rewrites metadata from the inspector dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Rewrite metadata");
    expect(await screen.findByText(/no in-place API/u)).toBeInTheDocument();
    expect(screen.getByText(/CopyObject and MetadataDirective=REPLACE/u)).toBeInTheDocument();
    expect(screen.getByText(/creates a new version on versioned buckets/u)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Content type"), {
      target: { value: "application/vnd.bucky+json" },
    });
    fireEvent.change(screen.getByLabelText("Content disposition"), {
      target: { value: 'attachment; filename="manifest.json"' },
    });
    fireEvent.change(screen.getByLabelText("Content encoding"), {
      target: { value: "gzip" },
    });
    fireEvent.change(screen.getByLabelText("Cache control"), {
      target: { value: "max-age=3600" },
    });
    fireEvent.change(screen.getByLabelText("User metadata"), {
      target: { value: "x-amz-meta-owner=ops" },
    });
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
  });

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
