/* @vitest-environment happy-dom */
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
    const userMetadata = await screen.findByLabelText("User metadata");
    fireEvent.change(userMetadata, {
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
    expectUserMetadataFieldError(userMetadata, "User metadata keys cannot be empty.");
    expect(
      screen.getByText(/MetadataDirective=REPLACE/u).closest('[data-slot="alert"]'),
    ).toBeInTheDocument();

    fireEvent.change(userMetadata, { target: { value: "owner=ops" } });
    expect(userMetadata).toHaveAttribute("aria-invalid", "false");
    expect(userMetadata).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByText("User metadata keys cannot be empty.")).not.toBeInTheDocument();
  });

  it("blocks metadata rewrites with duplicate user metadata keys before submit", async () => {
    const { api, user } = await openMetadataValidationDialog();
    const userMetadata = await screen.findByLabelText("User metadata");
    fireEvent.change(userMetadata, {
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
    expectUserMetadataFieldError(
      userMetadata,
      "User metadata keys are case-insensitive and must be unique.",
    );
  });
});

function expectUserMetadataFieldError(userMetadata: HTMLElement, message: string): void {
  const error = screen.getByText(message);
  expect(error).toHaveAttribute("data-slot", "field-error");
  expect(error).toHaveAttribute("id", "metadata-rewrite-user-metadata-error");
  expect(userMetadata).toHaveAttribute("aria-invalid", "true");
  expect(userMetadata).toHaveAttribute("aria-describedby", error.id);
  expect(userMetadata.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "true");
  expect(screen.getAllByText(message)).toHaveLength(1);
}
