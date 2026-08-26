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
    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    const rewriteGuidance = (await screen.findByText("Rewrites this object")).closest(
      '[data-slot="alert"]',
    );
    expect(rewriteGuidance).toHaveClass("text-card-foreground");
    expect(rewriteGuidance).not.toHaveClass("text-destructive");
    expect(screen.getByRole("button", { name: "Rewrite metadata" })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Content type"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("User metadata"), { target: { value: "" } });

    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rewrite metadata" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Rewrite metadata" }));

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
