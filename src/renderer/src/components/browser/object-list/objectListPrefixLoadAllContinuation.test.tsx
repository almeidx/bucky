/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
type ListPrefixRequest = Parameters<BuckyApi["listPrefix"]>[0];

describe("object list prefix load-all continuation integration", () => {
  installAppTestHooks();

  it("keeps multi-page load-all progress visible between continuation pages", async () => {
    const finalPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: ListPrefixRequest) => {
      if (request.continuationToken === "page-3") {
        return finalPage.promise;
      }
      if (request.continuationToken === "page-2") {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:page-two.log",
              type: "object" as const,
              key: "page-two.log",
              displayName: "page-two.log",
              size: 2,
            },
          ],
          continuationToken: "page-3",
          isTruncated: true,
          loadedCount: 4,
          statusMessage: "Loaded second page.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
          {
            id: "object:first-page-2.log",
            type: "object" as const,
            key: "first-page-2.log",
            displayName: "first-page-2.log",
            size: 1,
          },
          {
            id: "object:first-page-3.log",
            type: "object" as const,
            key: "first-page-3.log",
            displayName: "first-page-3.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 3,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("first-page.log")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All Rows dialog" });
    await user.click(within(dialog).getByRole("button", { name: "Load all rows" }));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ continuationToken: "page-3" }),
      ),
    );
    expect(await screen.findByText("Loading all rows (4 loaded).")).toBeInTheDocument();
    expect(screen.getByText("page-two.log")).toBeInTheDocument();

    await act(async () => {
      finalPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:final-page.log",
            type: "object" as const,
            key: "final-page.log",
            displayName: "final-page.log",
            size: 3,
          },
        ],
        isTruncated: false,
        loadedCount: 5,
        statusMessage: "End of prefix.",
      });
      await finalPage.promise;
    });

    expect(await screen.findByText("final-page.log")).toBeInTheDocument();
    expect(screen.getByText("End of prefix.")).toBeInTheDocument();
  });
});
