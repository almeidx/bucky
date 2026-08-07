/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
  deferred,
  installAppTestHooks,
  makeScrollableAwayFromEnd,
  makeScrollableNearEnd,
  nextTick,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list next-page flow", () => {
  installAppTestHooks();

  it("prefetches the next page near the list end without duplicate continuation requests", async () => {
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
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);

    fireEvent.scroll(objectListScroll);
    fireEvent.scroll(objectListScroll);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );
    expect(await screen.findByText("Loading next page.")).toBeInTheDocument();

    fireEvent.scroll(objectListScroll);
    await nextTick();

    expect(listPrefix).toHaveBeenCalledTimes(2);

    nextPage.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:next-page.log",
          type: "object" as const,
          key: "next-page.log",
          displayName: "next-page.log",
          size: 2,
        },
      ],
      isTruncated: false,
      loadedCount: 2,
      statusMessage: "End of prefix.",
    });

    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("does not prefetch the next page while the list is away from the end", async () => {
    const listPrefix = vi.fn(async () => ({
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
    }));
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableAwayFromEnd(objectList);

    fireEvent.scroll(objectListScroll);
    await nextTick();

    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel next page load")).not.toBeInTheDocument();
  });

  it("does not prefetch near the list end without a continuation token", async () => {
    const listPrefix = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:complete.log",
          type: "object" as const,
          key: "complete.log",
          displayName: "complete.log",
          size: 1,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("complete.log");
    const objectList = screen.getByLabelText("Object list");
    listPrefix.mockClear();
    const objectListScroll = makeScrollableNearEnd(objectList);

    fireEvent.scroll(objectListScroll);
    await nextTick();

    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.getByText("End of prefix.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel next page load")).not.toBeInTheDocument();
  });
});
