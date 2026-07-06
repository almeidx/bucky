/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../../shared/model.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../../test/appTestHarness.js";

type ListPrefix = BuckyApi["listPrefix"];

describe("optimistic delete folder-marker cleanup flow", () => {
  installAppTestHooks();

  it("deletes selected folder-marker rows as object keys when an implied prefix shares the key", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn<ListPrefix>(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "logs/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "logs/", prefix: "", type: "folder-marker", size: 0 }),
            makeObjectRow({ key: "report.txt", prefix: "", type: "object", size: 512 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("report.txt");
    const objectList = screen.getByLabelText("Object list");

    const prefixRow = within(objectList).getByText("Prefix").closest("tr");
    const markerRow = within(objectList).getByText("Folder marker").closest("tr");
    expect(prefixRow).toBeInstanceOf(HTMLElement);
    expect(markerRow).toBeInstanceOf(HTMLElement);

    fireEvent.click(markerRow as HTMLElement);

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["logs/"],
          selectedRowIds: ["folder-marker:logs/"],
        }),
      ),
    );
    expect(prefixRow).toHaveAttribute("aria-selected", "false");
    expect(markerRow).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByLabelText("Delete"));

    expect(await screen.findByText("Delete logs/?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed delete confirmation")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["logs/"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(within(objectList).queryByText("Folder marker")).not.toBeInTheDocument(),
    );
    expect(within(objectList).getByText("Prefix")).toBeInTheDocument();
  });
});
