/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { fillManualBucketName } from "./manualBucketInputFlowTestHelpers.js";

describe("manual bucket input normalization flow", () => {
  installAppTestHooks();

  it("pins percent-encoded manual S3 URI bucket names", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "reports-archive", status: "unverified" as const, manuallyPinned: true },
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const dialog = await fillManualBucketName(user, "s3://reports%2Darchive/path");
    await user.click(within(dialog).getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "reports-archive"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket reports-archive")).toBeInTheDocument();
  });

  it("pins manual S3 URI bucket names with case-insensitive schemes", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "reports", status: "unverified" as const, manuallyPinned: true },
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const dialog = await fillManualBucketName(user, "S3://reports/archive/2026.csv");
    await user.click(within(dialog).getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "reports"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket reports")).toBeInTheDocument();
  });

  it("blocks manual bucket names that decode to path-shaped S3 URI segments", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const dialog = await fillManualBucketName(user, "s3://reports%2Farchive/path");

    expect(within(dialog).getByRole("button", { name: "Save manual bucket" })).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Save and open manual bucket" }),
    ).toBeDisabled();
    expect(api.updateConnection).not.toHaveBeenCalled();
  });
});
