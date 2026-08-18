/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeObjectRow } from "../../../../../shared/model.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object selection move flow", () => {
  installAppTestHooks();

  it("starts recursive prefix rename plans from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Rename or Move" }));

    const dialog = await screen.findByRole("dialog", { name: "Rename / Move" });
    expect(dialog).toHaveAccessibleDescription(
      "Move the selected objects and review conflict handling before starting.",
    );
    expect(
      screen.getByText("Move the selected objects and review conflict handling before starting."),
    ).toHaveClass("sr-only");
    expect(screen.getByText(/not atomic/u)).toBeInTheDocument();
    expect(screen.getByText(/partial failure may leave data in both/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
    expect(
      screen.getByText(/Overwrite policy may replace existing destination objects/u),
    ).toBeInTheDocument();
    expect(screen.getByText("prefix archive/")).toBeInTheDocument();
    expect(
      screen.getByText(/Recursive prefix moves enumerate objects as the operation runs/u),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Typed rename confirmation")).toHaveValue("");
    expect(screen.getByLabelText("Start rename or move")).toBeDisabled();
    await user.type(screen.getByLabelText("Typed rename confirmation"), "wrong/");
    expect(screen.getByLabelText("Start rename or move")).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(api.startRename).not.toHaveBeenCalled();
    await user.clear(screen.getByLabelText("Typed rename confirmation"));
    await user.type(screen.getByLabelText("Typed rename confirmation"), "configs/");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          sourcePrefix: "configs/",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "overwrite",
          items: [],
          prefixItems: [{ sourcePrefix: "configs/", destinationPrefix: "archive/" }],
        }),
      ),
    );
  });

  it("moves selected folder-marker rows as object keys when an implied prefix shares the key", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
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
    const markerRow = within(objectList).getByText("Folder marker").closest("tr");
    expect(markerRow).toBeInstanceOf(HTMLElement);

    fireEvent.contextMenu(markerRow as HTMLElement, { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["logs/"],
          selectedRowIds: ["folder-marker:logs/"],
        }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Rename or Move" }));

    expect(await screen.findByRole("heading", { name: "Rename / Move" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed rename confirmation")).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
    expect(screen.getByText("archive/logs/")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          items: [
            expect.objectContaining({
              sourceKey: "logs/",
              destinationKey: "archive/logs/",
            }),
          ],
          prefixItems: [],
        }),
      ),
    );
  });
});
