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

describe("optimistic rename selection cleanup flow", () => {
  installAppTestHooks();

  it("keeps renamed rows visible when single-file selection cleanup persistence fails", async () => {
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
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    vi.mocked(api.startRename).mockClear();
    vi.mocked(api.updateTab).mockClear();

    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File dialog" });
    const nameInput = within(dialog).getByLabelText("New file name");
    await user.clear(nameInput);
    await user.type(nameInput, "schema.json");
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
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
    expect(
      await within(objectList).findByRole("rowheader", { name: "schema.json" }),
    ).toBeInTheDocument();
    expect(
      within(objectList).queryByRole("rowheader", { name: "meta.json" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        "Rename queued, but selection cleanup failed: State store unavailable.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename File dialog" })).not.toBeInTheDocument();
  });
});
