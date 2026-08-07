/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks } from "../../test/appTestHarness.js";
import {
  expectMetadataRewriteBlocked,
  metadataObjectDetails,
  openMetadataValidationDialog,
} from "./metadataDialogFlowTestHelpers.js";

describe("metadata dialog change-detection flow", () => {
  installAppTestHooks();

  it("blocks unchanged metadata rewrites before submit", async () => {
    const { api, user } = await openMetadataValidationDialog();

    await expectMetadataRewriteBlocked({
      api,
      user,
      warning: "No metadata changes were provided.",
    });
    const rewriteGuidance = screen
      .getByText(/MetadataDirective=REPLACE/u)
      .closest('[data-slot="alert"]');
    expect(rewriteGuidance).toHaveClass("text-card-foreground");
    expect(rewriteGuidance).not.toHaveClass("text-destructive");
    expect(
      screen.getByText("No metadata changes were provided.").closest('[data-slot="alert"]'),
    ).toHaveClass("text-destructive");

    await user.clear(screen.getByLabelText("Content type"));
    await user.type(screen.getByLabelText("Content type"), "application/vnd.bucky+json");

    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeEnabled();
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("treats reordered user metadata as unchanged before submit", async () => {
    const { api, user } = await openMetadataValidationDialog({
      api: {
        headObject: vi.fn(async () =>
          metadataObjectDetails({
            metadata: { owner: "ops", team: "platform" },
          }),
        ),
      },
    });
    fireEvent.change(await screen.findByLabelText("User metadata"), {
      target: { value: "team=platform\nowner=ops" },
    });

    await expectMetadataRewriteBlocked({
      api,
      user,
      warning: "No metadata changes were provided.",
    });
  });

  it("treats normalized user metadata prefixes as unchanged before submit", async () => {
    const { api, user } = await openMetadataValidationDialog({
      api: {
        headObject: vi.fn(async () =>
          metadataObjectDetails({
            metadata: { owner: "ops" },
          }),
        ),
      },
    });
    fireEvent.change(await screen.findByLabelText("User metadata"), {
      target: { value: "x-amz-meta-owner=ops" },
    });

    await expectMetadataRewriteBlocked({
      api,
      user,
      warning: "No metadata changes were provided.",
    });
  });

  it("allows metadata rewrites that clear existing metadata fields", async () => {
    const { api, user } = await openMetadataValidationDialog();
    expect(await screen.findByText("No metadata changes were provided.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Content type"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("User metadata"), { target: { value: "" } });

    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeEnabled();
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));

    await waitFor(() =>
      expect(api.startMetadataRewrite).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        storageClass: "Standard",
        contentType: undefined,
        contentDisposition: undefined,
        contentEncoding: undefined,
        cacheControl: undefined,
        userMetadata: {},
      }),
    );
    expect(api.startMetadataRewrite).toHaveBeenCalledOnce();
  });
});
