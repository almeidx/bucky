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

describe("metadata dialog archive restore guard flow", () => {
  installAppTestHooks();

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
