/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, within } from "@testing-library/react";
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
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const pathInput = screen.getByLabelText("Path or S3 URI");

    fireEvent.change(pathInput, { target: { value: "restricted/" } });
    fireEvent.submit(screen.getByRole("form", { name: "Path navigation" }));

    expect(await screen.findAllByText("The provider denied direct jump.")).not.toHaveLength(0);
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(bucketButton).toHaveTextContent("The provider denied direct jump.");
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: error",
      ),
    ).toHaveTextContent("error");
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();

    fireEvent.change(pathInput, { target: { value: "configs/" } });
    fireEvent.submit(screen.getByRole("form", { name: "Path navigation" }));

    expect(await screen.findByText("app.json")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: verified",
      ),
    ).toHaveTextContent("verified");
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
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.change(screen.getByLabelText("Path or S3 URI"), {
      target: { value: "s3:///restricted" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Path navigation" }));

    expect(await screen.findByText("Path jump failed.")).toBeInTheDocument();
    expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "s3:///restricted");
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: error",
      ),
    ).toHaveTextContent("error");
    expect(within(bucketButton).queryByText("Path jump failed.")).not.toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
  });
});
