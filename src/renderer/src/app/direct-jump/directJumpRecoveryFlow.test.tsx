/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("direct jump recovery flow", () => {
  installAppTestHooks();

  it("surfaces failed direct path jumps without clearing the current listing", async () => {
    const pathError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied direct jump.",
      hint: "Check that the credentials allow this path.",
    };
    const directJump = vi
      .fn()
      .mockRejectedValueOnce(pathError)
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "configs/",
        treatedAs: "prefix" as const,
        rows: {
          bucket: "example-backups",
          prefix: "configs/",
          rows: [
            {
              id: "object:configs/app.json",
              type: "object" as const,
              key: "configs/app.json",
              displayName: "app.json",
              size: 100,
            },
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        },
      });
    const { api } = await renderWithMockApi({
      api: {
        directJump,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const pathInput = screen.getByLabelText("Path or S3 URI");

    await user.type(pathInput, "restricted/{Enter}");

    expect(await screen.findAllByText("The provider denied direct jump.")).toHaveLength(2);
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).getByText("The provider denied direct jump.")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();

    await user.clear(pathInput);
    await user.type(pathInput, "configs/{Enter}");

    expect(await screen.findByText("app.json")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(
      within(bucketButton).queryByText("The provider denied direct jump."),
    ).not.toBeInTheDocument();
    expect(directJump).toHaveBeenCalledTimes(2);
  });

  it("marks the current bucket errored for malformed S3 path failures", async () => {
    const directJump = vi.fn().mockRejectedValue("provider transport closed");
    const { api } = await renderWithMockApi({
      api: {
        directJump,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.type(screen.getByLabelText("Path or S3 URI"), "s3:///restricted{Enter}");

    expect(await screen.findByText("Path jump failed.")).toBeInTheDocument();
    expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "s3:///restricted");
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).queryByText("Path jump failed.")).not.toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
  });
});
