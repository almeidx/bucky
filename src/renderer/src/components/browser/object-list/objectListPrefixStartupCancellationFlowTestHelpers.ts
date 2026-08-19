/* oxlint-disable vitest/require-mock-type-parameters */
import { waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { deferred, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  prefixResult,
  startupRow,
  type ListPrefixResult,
} from "./objectListPrefixListingFlowTestHelpers.js";

type CancelableStartupPrefix = ReturnType<typeof deferred<ListPrefixResult>>;
type CancelableStartupPrefixList = ReturnType<typeof createCancelableStartupPrefixList>;
type TestUser = ReturnType<typeof userEvent.setup>;

export async function startCancelableStartupPrefix(apiOverrides: Partial<BuckyApi> = {}): Promise<{
  api: BuckyApi;
  listPrefix: CancelableStartupPrefixList;
  requestId: string;
  startupPage: CancelableStartupPrefix;
  user: TestUser;
}> {
  const startupPage = deferred<ListPrefixResult>();
  const listPrefix = createCancelableStartupPrefixList(startupPage);
  const { api } = await renderWithMockApi({
    api: {
      ...apiOverrides,
      listPrefix,
    },
  });
  const user = userEvent.setup();

  await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
  const requestId = listPrefix.mock.calls[0]?.[0].requestId;
  expect(requestId).toEqual(expect.any(String));

  return { api, listPrefix, requestId: requestId as string, startupPage, user };
}

export function lateStartupPrefixResult(key = "late.txt"): ListPrefixResult {
  return prefixResult([startupRow(key)]);
}

function createCancelableStartupPrefixList(startupPage: { promise: Promise<ListPrefixResult> }) {
  return vi.fn<BuckyApi["listPrefix"]>(async () => startupPage.promise);
}
