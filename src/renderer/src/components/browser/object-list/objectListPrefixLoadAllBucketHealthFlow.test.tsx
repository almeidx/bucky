/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../../shared/types.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  loadAllObjectRow,
  loadAllResult,
  type ListPrefixRequest,
} from "./objectListPrefixLoadAllFlowTestHelpers.js";

describe("object list prefix load-all bucket health integration", () => {
  installAppTestHooks();

  it("marks the active bucket erroring when load-all fails and clears it on recovery", async () => {
    let continuationAttempts = 0;
    const listPrefix = vi.fn(async (request: ListPrefixRequest) => {
      if (request.continuationToken) {
        continuationAttempts += 1;
        if (continuationAttempts === 1) {
          throw {
            category: "network",
            title: "Provider offline",
            message: "The provider is offline.",
            hint: "Check the endpoint or network connection.",
          } satisfies NormalizedError;
        }
        return loadAllResult({
          rows: [loadAllObjectRow("next-page.log", 2)],
          loadedCount: 2,
        });
      }
      return loadAllResult({
        rows: [loadAllObjectRow("first-page.log")],
        continuationToken: "page-2",
        isTruncated: true,
        statusMessage: "Loaded first page.",
      });
    });
    await renderWithMockApi({ api: { listPrefix } });

    expect(await screen.findByText("first-page.log")).toBeInTheDocument();
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: verified",
      ),
    ).toHaveTextContent("verified");

    fireEvent.click(screen.getByRole("button", { name: "Load all rows" }));
    let dialog = await screen.findByRole("dialog", { name: "Load All Rows" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Load all rows" }));

    expect(listPrefix).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ continuationToken: "page-2" }),
    );
    expect(await screen.findAllByText("The provider is offline.")).not.toHaveLength(0);
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(bucketButton).toHaveTextContent("The provider is offline.");
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: error",
      ),
    ).toHaveTextContent("error");
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Load all rows" }));
    dialog = await screen.findByRole("dialog", { name: "Load All Rows" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Load all rows" }));

    expect(listPrefix).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ continuationToken: "page-2" }),
    );
    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: verified",
      ),
    ).toHaveTextContent("verified");
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
  });
});
