/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
  deferred,
  installAppTestHooks,
  makeScrollableNearEnd,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list next-page soft-ceiling flow", () => {
  installAppTestHooks();

  it("blocks automatic next-page prefetch at the row soft ceiling", async () => {
    const listPrefix = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:a.log",
          type: "object" as const,
          key: "a.log",
          displayName: "a.log",
          size: 1,
        },
        {
          id: "object:b.log",
          type: "object" as const,
          key: "b.log",
          displayName: "b.log",
          size: 2,
        },
      ],
      continuationToken: "page-2",
      isTruncated: true,
      loadedCount: 2,
      statusMessage: "Loaded first page.",
    }));
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("a.log");
    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep row soft ceiling" }));
    expect(screen.queryByText("Row Soft Ceiling")).not.toBeInTheDocument();
    listPrefix.mockClear();

    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectListScroll);

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.getByText("More available")).toBeInTheDocument();
    await settleVirtualScrollEnd();
  });

  it("opens the row soft-ceiling guard when next-page prefetch reaches the ceiling", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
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
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectListScroll);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );

    await act(async () => {
      nextPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:second-page.log",
            type: "object" as const,
            key: "second-page.log",
            displayName: "second-page.log",
            size: 2,
          },
        ],
        continuationToken: "page-3",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded second page.",
      });
      await nextPage.promise;
    });

    expect(await screen.findByText("second-page.log")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows; row soft ceiling reached.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Row Soft Ceiling" })).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    await settleVirtualScrollEnd();
  });
});

async function settleVirtualScrollEnd(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 175));
  });
}
