/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  expectMetadataRewriteBlocked,
  metadataObjectDetails,
  openMetadataValidationDialog,
} from "./metadataDialogFlowTestHelpers.js";

describe("metadata dialog validation flow", () => {
  installAppTestHooks();

  it.each([
    {
      case: "empty",
      value: "=ops",
      message: "User metadata keys cannot be empty.",
    },
    {
      case: "duplicate",
      value: "x-amz-meta-owner=ops\nOwner=platform",
      message: "User metadata keys are case-insensitive and must be unique.",
    },
  ])(
    "blocks metadata rewrites with $case user metadata keys before submit",
    async ({ value, message }) => {
      const { api, user } = await openMetadataValidationDialog();
      const userMetadata = await screen.findByLabelText("User metadata");
      fireEvent.change(userMetadata, { target: { value } });
      fireEvent.change(screen.getByLabelText("Content type"), {
        target: { value: "application/vnd.bucky+json" },
      });

      expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
      await expectMetadataRewriteBlocked({ api, user, warning: message });
      const error = screen.getByText(message);
      expect(error).toHaveAttribute("data-slot", "field-error");
      expect(error).toHaveAttribute("id", "metadata-rewrite-user-metadata-error");
      expect(userMetadata).toHaveAttribute("aria-invalid", "true");
      expect(userMetadata).toHaveAttribute("aria-describedby", error.id);
      expect(userMetadata.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "true");
      expect(screen.getAllByText(message)).toHaveLength(1);
      expect(
        screen.getByText(/MetadataDirective=REPLACE/u).closest('[data-slot="alert"]'),
      ).toBeInTheDocument();

      fireEvent.change(userMetadata, { target: { value: "owner=ops" } });
      expect(userMetadata).toHaveAttribute("aria-invalid", "false");
      expect(userMetadata).not.toHaveAttribute("aria-describedby");
      expect(screen.queryByText(message)).not.toBeInTheDocument();
    },
  );

  it("blocks metadata rewrite for archive objects that require restore first", async () => {
    const { api, user } = await openMetadataValidationDialog({
      api: {
        headObject: vi.fn(async () =>
          metadataObjectDetails({
            storageClass: "DEEP_ARCHIVE",
            metadata: { owner: "ops" },
          }),
        ),
      },
    });

    const restoreWarning = await screen.findByText(/restored first/u);
    expect(restoreWarning.closest('[data-slot="alert"]')).toHaveClass("text-destructive");

    fireEvent.change(screen.getByLabelText("Content type"), {
      target: { value: "application/vnd.bucky+json" },
    });

    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    await expectMetadataRewriteBlocked({
      api,
      user,
      warning: /restored first/u,
    });
  });
});
