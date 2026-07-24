/* oxlint-disable vitest/require-mock-type-parameters */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
  deferred,
  makeScrollableNearEnd,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

export type NextPageListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;

type ListPrefixRequest = Parameters<BuckyApi["listPrefix"]>[0];
type CancelableNextPage = ReturnType<typeof deferred<NextPageListPrefixResult>>;
type CancelableNextPageListPrefix = ReturnType<typeof createCancelableNextPageListPrefix>;
type TestUser = ReturnType<typeof userEvent.setup>;

export async function startCancelableNextPage(apiOverrides: Partial<BuckyApi> = {}): Promise<{
  api: BuckyApi;
  listPrefix: CancelableNextPageListPrefix;
  nextPage: CancelableNextPage;
  requestId: string;
  user: TestUser;
}> {
  const nextPage = deferred<NextPageListPrefixResult>();
  const listPrefix = createCancelableNextPageListPrefix(nextPage);
  const { api } = await renderWithMockApi({
    api: {
      ...apiOverrides,
      listPrefix,
    },
  });
  const user = userEvent.setup();

  await screen.findByText("first-page.log");
  const objectList = screen.getByLabelText("Object list");
  const objectListScroll = makeScrollableNearEnd(objectList);
  fireEvent.scroll(objectListScroll);

  await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
  expect(listPrefix).toHaveBeenLastCalledWith(
    expect.objectContaining({ continuationToken: "page-2" }),
  );
  const requestId = listPrefix.mock.calls[1]?.[0].requestId;
  expect(requestId).toEqual(expect.any(String));

  return { api, listPrefix, nextPage, requestId: requestId as string, user };
}

export function lateNextPageResult(): NextPageListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "",
    rows: [
      {
        id: "object:late-next-page.log",
        type: "object",
        key: "late-next-page.log",
        displayName: "late-next-page.log",
        size: 2,
      },
    ],
    isTruncated: false,
    loadedCount: 2,
    statusMessage: "End of prefix.",
  };
}

export function expectFirstPageStillPending(): void {
  expect(screen.getByText("first-page.log")).toBeInTheDocument();
  expect(screen.queryByText("late-next-page.log")).not.toBeInTheDocument();
  expect(screen.getByText("More available")).toBeInTheDocument();
}

function createCancelableNextPageListPrefix(nextPage: {
  promise: Promise<NextPageListPrefixResult>;
}) {
  return vi.fn(async (request: ListPrefixRequest) => {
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
}
