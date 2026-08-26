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

  it("rewrites metadata from the inspector dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Rewrite metadata");
    expect(await screen.findByRole("heading", { name: "Rewrite metadata" })).toBeInTheDocument();
    expect(screen.getByText("Object").parentElement).toHaveTextContent("manifest.json");
    expect(
      screen.getByText("Rewrites this object").closest('[data-slot="alert"]'),
    ).toHaveTextContent("May change the ETag and create a new version.");
    expect(screen.queryByText(/CopyObject|MetadataDirective=REPLACE/u)).not.toBeInTheDocument();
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
    await user.click(screen.getByRole("button", { name: "Rewrite metadata" }));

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
    await user.click(screen.getByRole("button", { name: "Rewrite metadata" }));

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
