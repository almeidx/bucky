/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../../shared/model.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../../test/appTestHarness.js";

describe("optimistic rename inspector retarget flow", () => {
  installAppTestHooks();

  it("updates open inspector details after an optimistic single-file rename", async () => {
    const row = makeObjectRow({
      key: "api/meta.json",
      prefix: "api/",
      type: "object",
      size: 42,
      contentType: "application/json",
    });
    const { api } = await renderWithMockApi({
      state: { prefix: "api/" },
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [row],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
        headObject: vi.fn(async (_connectionId, bucket, key) => ({
          bucket,
          key,
          escapedKey: key,
          s3Uri: `s3://${bucket}/${key}`,
          size: 42,
          lastModified: "2026-06-05T03:15:00.000Z",
          etag: "etag-meta",
          checksum: {},
          storageClass: "STANDARD",
          contentType: "application/json",
          contentDisposition: "",
          contentEncoding: "",
          cacheControl: "",
          metadata: {},
          detectedRegion: "us-east-1",
        })),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    await user.click(inspectorView.getByRole("button", { name: "Object address" }));
    expect(
      await inspectorView.findByText("s3://example-backups/api/meta.json"),
    ).toBeInTheDocument();
    vi.mocked(api.startRename).mockClear();

    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File" });
    const nameInput = within(dialog).getByLabelText("New file name");
    await user.clear(nameInput);
    await user.type(nameInput, "schema.json");
    await user.click(within(dialog).getByLabelText("Rename file"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    expect(await inspectorView.findByRole("heading", { name: "schema.json" })).toBeInTheDocument();
    await user.click(inspectorView.getByRole("button", { name: "Object address" }));
    expect(
      await inspectorView.findByText("s3://example-backups/api/schema.json"),
    ).toBeInTheDocument();
    expect(inspectorView.queryByText("s3://example-backups/api/meta.json")).not.toBeInTheDocument();
    expect(inspectorView.getAllByText("api/schema.json").length).toBeGreaterThan(1);
  });
});
