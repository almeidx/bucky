/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../test/appTestHarness.js";
import { openMetadataValidationDialog } from "./metadataDialogFlowTestHelpers.js";

describe("metadata dialog change-detection flow", () => {
  installAppTestHooks();

  it("allows metadata rewrites that clear existing metadata fields", async () => {
    const { api, user } = await openMetadataValidationDialog();
    expect(await screen.findByText("No metadata changes were provided.")).toBeInTheDocument();
    const rewriteGuidance = screen
      .getByText(/MetadataDirective=REPLACE/u)
      .closest('[data-slot="alert"]');
    expect(rewriteGuidance).toHaveClass("text-card-foreground");
    expect(rewriteGuidance).not.toHaveClass("text-destructive");
    expect(
      screen.getByText("No metadata changes were provided.").closest('[data-slot="alert"]'),
    ).toHaveClass("text-destructive");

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
