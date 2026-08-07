/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../../shared/types.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list refresh bucket health flow", () => {
  installAppTestHooks();

  it("marks the active bucket erroring when prefix refresh fails and clears it on recovery", async () => {
    const prefixResult = {
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:manifest.json",
          type: "object" as const,
          key: "manifest.json",
          displayName: "manifest.json",
          size: 3481,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    };
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce(prefixResult)
      .mockRejectedValueOnce({
        category: "network",
        title: "Provider offline",
        message: "The provider is offline.",
        hint: "Check the endpoint or network connection.",
      } satisfies NormalizedError)
      .mockResolvedValueOnce(prefixResult);
    await renderWithMockApi({ api: { listPrefix } });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: verified",
      ),
    ).toHaveTextContent("verified");

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findAllByText("The provider is offline.")).not.toHaveLength(0);
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(bucketButton).toHaveTextContent("The provider is offline.");
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: error",
      ),
    ).toHaveTextContent("error");
    expect(screen.getByText("manifest.json")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(3));
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: verified",
      ),
    ).toHaveTextContent("verified");
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
  });

  it("surfaces throttling prefix refresh failures as bucket health errors", async () => {
    const prefixResult = {
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:manifest.json",
          type: "object" as const,
          key: "manifest.json",
          displayName: "manifest.json",
          size: 3481,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    };
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce(prefixResult)
      .mockRejectedValueOnce({
        category: "throttling",
        title: "Provider throttled the request",
        message: "The provider is slowing requests down.",
        hint: "Bucky will back off through the SDK retry policy; retry later if the operation fails.",
        httpStatus: 429,
        providerRequestId: "REQ-RATE-LIMIT",
        retryCount: 2,
      } satisfies NormalizedError);
    await renderWithMockApi({ api: { listPrefix } });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findAllByText("The provider is slowing requests down.")).not.toHaveLength(
      0,
    );
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(bucketButton).toHaveTextContent("The provider is slowing requests down.");
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: error",
      ),
    ).toHaveTextContent("error");
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
  });
});
