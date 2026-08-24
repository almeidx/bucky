/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { NormalizedError } from "../../../../../shared/types.js";
import {
  installAppTestHooks,
  makeScrollableAwayFromEnd,
  makeScrollableNearEnd,
  nextTick,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  prefixResult,
  startupRow,
  type ListPrefixResult,
} from "./objectListPrefixListingFlowTestHelpers.js";
import { renderWithSnapshotSwitch } from "./objectListSnapshotSwitchTestHelpers.js";

installAppTestHooks();

function truncatedFirstPage(): ListPrefixResult {
  return {
    ...prefixResult([startupRow("first-page.log", 1)]),
    continuationToken: "page-2",
    isTruncated: true,
    statusMessage: "Loaded first page.",
  };
}

function lastNextPage(): ListPrefixResult {
  return { ...prefixResult([startupRow("next-page.log", 2)]), loadedCount: 2 };
}

function pagedListPrefix(nextPage: () => Promise<ListPrefixResult>) {
  return vi.fn<BuckyApi["listPrefix"]>(async (request) => {
    if (request.continuationToken) {
      return nextPage();
    }
    return truncatedFirstPage();
  });
}

const nextPageFailureCases = [
  {
    errorShape: "a normalized provider error",
    expectedMessage: "Next page failed: The provider is offline.",
    findMessage: (text: string) => screen.findAllByText(text),
    reject: () =>
      Promise.reject({
        category: "network",
        title: "Provider offline",
        message: "The provider is offline.",
        hint: "Check the endpoint or network connection.",
      } satisfies NormalizedError),
  },
  {
    errorShape: "an unstructured error",
    expectedMessage: "Next page failed: The request failed.",
    findMessage: (text: string) => screen.findByText(text),
    reject: () => Promise.reject("provider failed"),
  },
  {
    errorShape: "a plain Error",
    expectedMessage: "Next page failed: Continuation token expired.",
    findMessage: (text: string) => screen.findByText(text),
    reject: () => Promise.reject(new Error("Continuation token expired.")),
  },
] as const;

describe("object list next-page flow", () => {
  it("prefetches the next page near the list end without duplicate continuation requests", async () => {
    const nextPage = Promise.withResolvers<ListPrefixResult>();
    const listPrefix = pagedListPrefix(() => nextPage.promise);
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
    const loadingBadge = screen.getByText("Loading more").closest('[data-slot="badge"]');
    expect(loadingBadge).toHaveAttribute("data-variant", "secondary");
    expect(loadingBadge?.querySelector('[data-slot="spinner"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(objectList).toHaveAttribute("aria-busy", "true");
    expect(objectList.closest("section")).not.toHaveAttribute("aria-busy");
    expect(screen.getByText("Loading next page.")).toHaveAttribute("aria-atomic", "true");

    fireEvent.scroll(objectListScroll);
    await nextTick();

    expect(listPrefix).toHaveBeenCalledTimes(2);

    nextPage.resolve(lastNextPage());

    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows. End of prefix.")).toBeInTheDocument();
    expect(objectList).not.toHaveAttribute("aria-busy");
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("does not prefetch the next page while the list is away from the end", async () => {
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () => truncatedFirstPage());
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
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () =>
      prefixResult([startupRow("complete.log", 1)]),
    );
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

describe("object list next-page recovery flow", () => {
  it.each(nextPageFailureCases)(
    "keeps the loaded page usable when next-page prefetch fails with $errorShape",
    async ({ expectedMessage, findMessage, reject }) => {
      const listPrefix = pagedListPrefix(reject);
      await renderWithMockApi({ api: { listPrefix } });

      await screen.findByText("first-page.log");
      const objectListScroll = makeScrollableNearEnd(screen.getByLabelText("Object list"));
      fireEvent.scroll(objectListScroll);

      await findMessage(expectedMessage);
      expect(screen.getByText("first-page.log")).toBeInTheDocument();
      expect(screen.getByText("More available")).toBeInTheDocument();
      expect(screen.getByText("Load failed")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Retry next page" })).toBeEnabled();
      expect(listPrefix).toHaveBeenCalledTimes(2);
    },
  );

  it("retries a failed continuation from the keyboard and returns focus to the grid", async () => {
    let continuationAttempts = 0;
    const listPrefix = pagedListPrefix(async () => {
      continuationAttempts += 1;
      if (continuationAttempts === 1) {
        throw new Error("Continuation token expired.");
      }
      return lastNextPage();
    });
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    fireEvent.scroll(makeScrollableNearEnd(objectList));

    const retry = await screen.findByRole("button", { name: "Retry next page" });
    retry.focus();
    fireEvent.click(retry, { detail: 0 });

    expect(objectList).toHaveFocus();
    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("button", { name: "Retry next page" })).not.toBeInTheDocument();
    expect(screen.queryByText("Load failed")).not.toBeInTheDocument();
  });
});

describe("object list next-page stale flow", () => {
  it("ignores next-page prefetch rows after active tab snapshot changes", async () => {
    const nextPage = Promise.withResolvers<ListPrefixResult>();
    const listPrefix = pagedListPrefix(() => nextPage.promise);
    const { switchActiveTab } = await renderWithSnapshotSwitch({ listPrefix });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectListScroll);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await switchActiveTab();
    await act(async () => {
      nextPage.resolve({
        ...prefixResult([startupRow("late-next-page.log", 2)]),
        loadedCount: 2,
      });
      await nextPage.promise;
    });

    expect(
      await screen.findByText("Prefix context changed. Refresh again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("late-next-page.log")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
