/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  expectPresignDialogClosed,
  renderSelectedManifest,
} from "./presignDialogGuardFlowTestHelpers.js";

describe("presign dialog preflight failure flow", () => {
  installAppTestHooks();

  it("keeps presign closed when the detail refresh fails", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const { api, user } = await renderSelectedManifest();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.headObject).mockRejectedValueOnce(detailsError);

    await user.click(screen.getByLabelText("Create presigned URL"));

    expect(await screen.findByText("The provider denied head object.")).toBeInTheDocument();
    expectPresignDialogClosed();
    expect(api.presign).not.toHaveBeenCalled();
  }, 10_000);
});
