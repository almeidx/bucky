/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../../shared/types.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  confirmLoadAllRows,
  loadAllObjectRow,
  loadAllResult,
  openLoadAllRowsDialog,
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
    const user = userEvent.setup();

    expect(await screen.findByText("first-page.log")).toBeInTheDocument();
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();

    await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));

    expect(listPrefix).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ continuationToken: "page-2" }),
    );
    expect(await screen.findAllByText("The provider is offline.")).toHaveLength(2);
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).getByText("The provider is offline.")).toBeInTheDocument();
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();

    await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));

    expect(listPrefix).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ continuationToken: "page-2" }),
    );
    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
  });
});
