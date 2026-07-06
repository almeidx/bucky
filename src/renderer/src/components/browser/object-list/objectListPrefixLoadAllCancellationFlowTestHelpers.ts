import { screen } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
  confirmLoadAllRows,
  loadAllObjectRow,
  loadAllResult,
  openLoadAllRowsDialog,
  type ListPrefixRequest,
  type ListPrefixResult,
} from "./objectListPrefixLoadAllFlowTestHelpers.js";

type ListPrefix = BuckyApi["listPrefix"];

export type CancelableLoadAllListPrefix = ReturnType<typeof createCancelableLoadAllListPrefix>;

export function createCancelableLoadAllListPrefix(nextPage: {
  promise: Promise<ListPrefixResult>;
}) {
  return vi.fn<ListPrefix>(async (request: ListPrefixRequest) => {
    if (request.continuationToken) {
      return nextPage.promise;
    }
    return loadAllResult({
      rows: [
        loadAllObjectRow("a.bin", 1),
        loadAllObjectRow("b.bin", 2),
        loadAllObjectRow("c.bin", 3),
      ],
      continuationToken: "page-2",
      isTruncated: true,
      loadedCount: 3,
      statusMessage: "Loaded first page.",
    });
  });
}

export async function startCancelableLoadAll(
  listPrefix: CancelableLoadAllListPrefix,
): Promise<{ requestId: string | undefined; user: UserEvent }> {
  const user = userEvent.setup();
  await screen.findByText("a.bin");
  const dialog = await openLoadAllRowsDialog(user);
  await confirmLoadAllRows(user, dialog);
  await vi.waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));

  return {
    requestId: listPrefix.mock.calls[1]?.[0].requestId,
    user,
  };
}

export function lateLoadAllPageResult(): ListPrefixResult {
  return loadAllResult({
    rows: [loadAllObjectRow("d.bin", 4)],
  });
}
