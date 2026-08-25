/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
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
    statusMessage: "More rows available.",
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
    expectedMessage: "Couldn't load more objects: The provider is offline.",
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
    expectedMessage: "Couldn't load more objects: The request failed.",
    findMessage: (text: string) => screen.findByText(text),
    reject: () => Promise.reject("provider failed"),
  },
  {
    errorShape: "a plain Error",
    expectedMessage: "Couldn't load more objects: Continuation token expired.",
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
    const progress = await screen.findByText("Loading more objects");
    const progressRegion = progress.closest("[data-object-table-continuation]");
    expect(screen.queryByRole("status", { name: "Loading" })).not.toBeInTheDocument();
    expect(progressRegion).toHaveAttribute("aria-atomic", "true");
    expect(progressRegion).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByLabelText("Cancel next page load")).not.toBeInTheDocument();

    fireEvent.scroll(objectListScroll);
    await nextTick();

    expect(listPrefix).toHaveBeenCalledTimes(2);

    nextPage.resolve(lastNextPage());

    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows. End of prefix.")).toBeInTheDocument();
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
    expect(screen.queryByText("More rows available.")).not.toBeInTheDocument();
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
      expect(
        screen.getByRole("button", { name: "Retry loading more objects" }),
      ).toBeInTheDocument();
      expect(listPrefix).toHaveBeenCalledTimes(2);
    },
  );

  it("suppresses an automatic retry after failure and lets keyboard retry restore focus", async () => {
    let continuationAttempts = 0;
    const listPrefix = pagedListPrefix(async () => {
      continuationAttempts += 1;
      if (continuationAttempts === 1) {
        throw new Error("Continuation token expired.");
      }
      return lastNextPage();
    });
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectListScroll);
    fireEvent.scroll(objectListScroll);

    const retry = await screen.findByRole("button", { name: "Retry loading more objects" });
    expect(
      screen.getByText("Couldn't load more objects: Continuation token expired."),
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 75));
    expect(listPrefix).toHaveBeenCalledTimes(2);
    retry.focus();
    await user.keyboard("{Enter}");

    expect(objectList).toHaveFocus();
    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
    expect(
      screen.queryByRole("button", { name: "Retry loading more objects" }),
    ).not.toBeInTheDocument();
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
