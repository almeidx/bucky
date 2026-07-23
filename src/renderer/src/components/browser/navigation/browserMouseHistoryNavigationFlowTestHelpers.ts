/* oxlint-disable vitest/require-mock-type-parameters */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { renderWithMockApi } from "../../../test/appTestHarness.js";

export function mouseHistoryListPrefix({ withContentType = false } = {}) {
  return vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows:
      request.prefix === ""
        ? [
            {
              id: "prefix:configs/",
              type: "prefix" as const,
              key: "configs/",
              displayName: "configs",
            },
          ]
        : [
            {
              id: `object:${request.prefix}item.json`,
              type: "object" as const,
              key: `${request.prefix}item.json`,
              displayName: "item.json",
              size: 128,
              ...(withContentType ? { contentType: "application/json" } : {}),
            },
          ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  }));
}

export async function renderAtConfigsPrefix({ withContentType = false } = {}) {
  const listPrefix = mouseHistoryListPrefix({ withContentType });
  const headObject = vi.fn<BuckyApi["headObject"]>(async (_connectionId, bucket, key) => ({
    bucket,
    contentType: "application/json",
    escapedKey: key,
    key,
    metadata: {},
    s3Uri: `s3://${bucket}/${key}`,
    size: 128,
  }));
  const { api } = await renderWithMockApi({ api: { headObject, listPrefix } });
  const user = userEvent.setup();

  await screen.findByText("configs");
  await user.dblClick(screen.getByText("configs"));
  await waitFor(() =>
    expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
  );
  await waitFor(() =>
    expect(api.updateTab).toHaveBeenLastCalledWith(
      expect.objectContaining({ prefix: "configs/", loaded: true }),
    ),
  );

  return { api, listPrefix, user };
}

export function fireHistoryMouseButton(button: 3 | 4): void {
  fireEvent.mouseDown(window, { button });
  fireEvent.mouseUp(window, { button });
}
