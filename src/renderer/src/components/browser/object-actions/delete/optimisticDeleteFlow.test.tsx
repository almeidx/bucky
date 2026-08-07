/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeObjectRow } from "../../../../../../shared/model.js";
import {
  chooseInspectorAction,
  connectionId,
  deferred,
  emitNativeMenuCommand,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../../../test/appTestHarness.js";

describe("optimistic delete flow", () => {
  installAppTestHooks();

  it("removes queued multi-object deletes from the loaded rows immediately", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Delete"));
    expect(await screen.findByText("Delete 2 selected objects?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "README.md" })).toBeNull();
    expect(within(objectList).getByRole("rowheader", { name: "configs" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "2 selected" })).not.toBeInTheDocument();
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
  });

  it("does not report optimistic delete row removal when refresh already removed the row", async () => {
    const refreshedRows = [
      makeObjectRow({ key: "README.md", prefix: "", type: "object", size: 1200 }),
    ];
    const refreshedPage = {
      bucket: "example-backups",
      prefix: "",
      rows: refreshedRows,
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    };
    const refresh = deferred<typeof refreshedPage>();
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          makeObjectRow({ key: "manifest.json", prefix: "", type: "object", size: 3481 }),
          ...refreshedRows,
        ],
        isTruncated: false,
        loadedCount: 2,
        statusMessage: "End of prefix.",
      })
      .mockImplementationOnce(() => refresh.promise);
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    await selectManifest(user);
    await emitNativeMenuCommand(api, "refresh");
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await chooseInspectorAction(user, "Delete object");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });

    await act(async () => {
      refresh.resolve(refreshedPage);
      await refresh.promise;
    });
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { hidden: true, name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(objectList).getByRole("rowheader", { hidden: true, name: "README.md" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();

    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
    expect(screen.queryByText(/Delete queued; removed/u)).not.toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(within(objectList).getByRole("rowheader", { name: "README.md" })).toBeInTheDocument();
  });
});
