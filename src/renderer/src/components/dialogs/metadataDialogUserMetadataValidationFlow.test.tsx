/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  expectMetadataRewriteBlocked,
  openMetadataValidationDialog,
} from "./metadataDialogFlowTestHelpers.js";

describe("metadata dialog user-metadata validation flow", () => {
  installAppTestHooks();

  it("blocks metadata rewrites with empty user metadata keys before submit", async () => {
    const { api, user } = await openMetadataValidationDialog();
    fireEvent.change(await screen.findByLabelText("User metadata"), {
      target: { value: "=ops" },
    });
    fireEvent.change(screen.getByLabelText("Content type"), {
      target: { value: "application/vnd.bucky+json" },
    });

    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    await expectMetadataRewriteBlocked({
      api,
      user,
      warning: "User metadata keys cannot be empty.",
    });
  });

  it("blocks metadata rewrites with duplicate user metadata keys before submit", async () => {
    const { api, user } = await openMetadataValidationDialog();
    fireEvent.change(await screen.findByLabelText("User metadata"), {
      target: { value: "x-amz-meta-owner=ops\nOwner=platform" },
    });
    fireEvent.change(screen.getByLabelText("Content type"), {
      target: { value: "application/vnd.bucky+json" },
    });

    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    await expectMetadataRewriteBlocked({
      api,
      user,
      warning: "User metadata keys are case-insensitive and must be unique.",
    });
  });
});
