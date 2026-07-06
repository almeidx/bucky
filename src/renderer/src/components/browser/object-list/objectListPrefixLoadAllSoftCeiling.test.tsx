/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  confirmLoadAllRows,
  loadAllObjectRow,
  loadAllResult,
  openLoadAllRowsDialog,
} from "./objectListPrefixLoadAllFlowTestHelpers.js";

describe("object list prefix load-all soft-ceiling integration", () => {
  installAppTestHooks();

  it("stops load-all at the row soft ceiling until the user raises it", async () => {
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
      if (request.continuationToken) {
        return loadAllResult({
          rows: [loadAllObjectRow("d.bin", 4), loadAllObjectRow("e.bin", 5)],
          continuationToken: "page-3",
          isTruncated: true,
          loadedCount: 5,
          statusMessage: "Loaded second page.",
        });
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
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 4 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    const dialog = await openLoadAllRowsDialog(user);
    await confirmLoadAllRows(user, dialog);

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );

    await user.clear(screen.getByLabelText("New row soft ceiling"));
    await user.type(screen.getByLabelText("New row soft ceiling"), "6000");
    await user.click(screen.getByRole("button", { name: "Raise row soft ceiling" }));

    expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000);
  });

  it("does not start load-all when the current rows are already at the soft ceiling", async () => {
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () =>
      loadAllResult({
        rows: [loadAllObjectRow("a.bin", 1), loadAllObjectRow("b.bin", 2)],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      }),
    );
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep row soft ceiling" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Row Soft Ceiling dialog" }),
      ).not.toBeInTheDocument(),
    );
    listPrefix.mockClear();

    const dialog = await openLoadAllRowsDialog(user);
    await confirmLoadAllRows(user, dialog);

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows; row soft ceiling reached.")).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.getByText("More available")).toBeInTheDocument();
  });
});
