/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState } from "../../../../../shared/types.js";
import { setThemeMode } from "../../../state/themeModeStore.js";
import {
  installAppTestHooks,
  makeState,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../../test/appTestHarness.js";
import { multiSelectionObjectRows } from "./objectListSelectionFlowTestHelpers.js";
import {
  captureUnhandledRejections,
  manifestTableRow,
  objectTableRow,
  stateStoreUnavailableMessage,
} from "./objectListSelectionPersistenceFlowTestHelpers.js";
import { renderWithSnapshotSwitch } from "./objectListSnapshotSwitchTestHelpers.js";

installAppTestHooks();

const selectionFailureMessage = `Selection update failed: ${stateStoreUnavailableMessage}`;

const selectionPersistenceFailureCases = [
  {
    name: "surfaces row selection persistence failures without loading object details",
    selectedKeys: ["manifest.json"],
    selectedRowIds: ["object:manifest.json"],
    unselectedRowsAfterFailure: [],
    interact: async () => {
      fireEvent.click(screen.getByText("manifest.json"));
    },
  },
  {
    name: "surfaces select-all persistence failures without replacing the listing",
    selectedKeys: ["configs/", "manifest.json", "README.md"],
    selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
    unselectedRowsAfterFailure: ["configs", "manifest.json", "README.md"],
    interact: async (user: UserEvent) => {
      screen.getByLabelText("Object list").focus();
      await user.keyboard("{Control>}a{/Control}");
    },
  },
] as const;

describe("object list pointer selection", () => {
  it("replaces and contracts pointer ranges while preserving toggle selection", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    const objectList = screen.getByLabelText("Object list");

    fireEvent.click(within(objectList).getByText("configs"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );

    fireEvent.click(within(objectList).getByText("README.md"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:README.md"],
        }),
      ),
    );

    fireEvent.click(within(objectList).getByText("manifest.json"), { shiftKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json", "README.md"],
          selectedRowIds: ["object:manifest.json", "object:README.md"],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();
    expect(objectTableRow("configs")).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("2 objects")).toBeInTheDocument();

    fireEvent.click(within(objectList).getByText("README.md"), { shiftKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["README.md"],
          selectedRowIds: ["object:README.md"],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledTimes(4);
    expect(objectTableRow("manifest.json")).toHaveAttribute("aria-selected", "false");
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        expect.anything(),
        "example-backups",
        "README.md",
        false,
      ),
    );
  });

  it("serializes rapid toggles and keeps the latest intent after an earlier rejection", async () => {
    const firstUpdate = Promise.withResolvers<AppState>();
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => firstUpdate.promise);
    const objectList = screen.getByLabelText("Object list");

    fireEvent.click(within(objectList).getByText("configs"));
    fireEvent.click(within(objectList).getByText("manifest.json"), { ctrlKey: true });

    await waitFor(() => expect(api.updateTab).toHaveBeenCalledOnce());
    expect(api.updateTab).toHaveBeenLastCalledWith(
      expect.objectContaining({ selectedRowIds: ["prefix:configs/"] }),
    );

    await act(async () => {
      firstUpdate.reject(new Error(stateStoreUnavailableMessage));
      await firstUpdate.promise.catch(() => undefined);
    });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json"],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();
  });

  it("restores committed inspector state when a later selection intent fails", async () => {
    const firstUpdate = Promise.withResolvers<AppState>();
    const secondUpdate = Promise.withResolvers<AppState>();
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab)
      .mockImplementationOnce(() => firstUpdate.promise)
      .mockImplementationOnce(() => secondUpdate.promise);
    const objectList = screen.getByLabelText("Object list");

    fireEvent.click(within(objectList).getByText("manifest.json"));
    fireEvent.click(within(objectList).getByText("README.md"), { ctrlKey: true });

    await waitFor(() => expect(api.updateTab).toHaveBeenCalledOnce());
    await act(async () => {
      firstUpdate.resolve(
        makeState({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      );
      await firstUpdate.promise;
    });
    await waitFor(() => expect(api.updateTab).toHaveBeenCalledTimes(2));
    expect(api.headObject).not.toHaveBeenCalled();

    await act(async () => {
      secondUpdate.reject(new Error(stateStoreUnavailableMessage));
      await secondUpdate.promise.catch(() => undefined);
    });

    expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "true");
    expect(objectTableRow("README.md")).toHaveAttribute("aria-selected", "false");
    expect(api.headObject).toHaveBeenCalledWith(
      expect.anything(),
      "example-backups",
      "manifest.json",
      false,
    );
  });

  it("drops stale restored row ids when pointer selection is updated", async () => {
    const state = makeState();
    state.tabs[0] = {
      ...state.tabs[0]!,
      selectedKeys: ["missing.json"],
      selectedRowIds: ["object:missing.json"],
    };
    const { api } = await renderWithMockApi({ appState: state });

    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.click(within(objectList).getByText("manifest.json"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("1 selected");
  });

  it("indicates when additional selected rows are hidden in the inspector", async () => {
    const rows = multiSelectionObjectRows();
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows,
          isTruncated: false,
          loadedCount: rows.length,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("item-9.txt");
    vi.mocked(api.updateTab).mockClear();
    screen.getByLabelText("Object list").focus();

    await user.keyboard("{Control>}a{/Control}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: rows.map((row) => row.key),
          selectedRowIds: rows.map((row) => row.id),
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(await screen.findByRole("heading", { name: "9 selected" })).toBeInTheDocument();
    const selectedRows = screen.getByLabelText("Selected rows");
    expect(selectedRows).toHaveAttribute("data-slot", "item-group");
    expect(within(selectedRows).getAllByRole("listitem")).toHaveLength(9);
    expect(within(selectedRows).getByText("item-1.txt")).toBeInTheDocument();
    expect(within(selectedRows).getByText("item-8.txt")).toBeInTheDocument();
    expect(within(selectedRows).queryByText("item-9.txt")).not.toBeInTheDocument();
    expect(within(selectedRows).getByText("1 more selected")).toBeInTheDocument();
  });
});

describe("object list Escape selection clearing", () => {
  it("clears object selection with Escape", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "true");

    vi.mocked(api.updateTab).mockClear();
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(screen.getByText("No selection")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "false");
  });

  it("leaves object list state untouched when Escape has no selected rows", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    vi.mocked(api.updateTab).mockClear();

    fireEvent.keyDown(objectList, { key: "Escape" });

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "false");
  });

  it("keeps selected rows visible when Escape selection cleanup fails", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error(stateStoreUnavailableMessage));

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(
      await screen.findByText("Selection clear failed: State store unavailable."),
    ).toBeInTheDocument();
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
    expect(manifestTableRow()).toHaveAttribute("aria-selected", "true");
    expect(api.headObject).not.toHaveBeenCalled();
  });

  it("preserves a newer row focus when the app rerenders during a pending Escape clear", async () => {
    const clearUpdate = Promise.withResolvers<AppState>();
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => clearUpdate.promise);
    const objectList = screen.getByLabelText("Object list");

    fireEvent.keyDown(objectList, { key: "Escape" });
    await waitFor(() => expect(api.updateTab).toHaveBeenCalledOnce());
    act(() => setThemeMode("dark"));
    await waitFor(() => expect(document.documentElement).toHaveAttribute("data-theme", "dark"));
    fireEvent.click(within(objectList).getByText("README.md"));

    await act(async () => {
      clearUpdate.resolve(makeState({ selectedKeys: [], selectedRowIds: [] }));
      await clearUpdate.promise;
    });

    await waitFor(() => expect(api.updateTab).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(objectTableRow("README.md")).toHaveAttribute("aria-selected", "true"),
    );
    const readmeCell = objectTableRow("README.md").querySelector('[aria-colindex="1"]');
    expect(readmeCell).toBeInstanceOf(HTMLTableCellElement);
    expect(objectList).toHaveAttribute("aria-activedescendant", readmeCell?.id);
    expect(readmeCell).toHaveAttribute("data-active-cell", "true");
  });

  it("clears a focused-but-unselected row with Escape after selection persistence fails", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = manifestTableRow();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error(stateStoreUnavailableMessage));

    await user.click(screen.getByRole("rowheader", { name: "manifest.json" }));

    await screen.findByText(selectionFailureMessage);
    const manifestCell = manifestRow.querySelector('[aria-colindex="1"]');
    expect(manifestCell).toBeInstanceOf(HTMLTableCellElement);
    expect(objectList).toHaveAttribute("aria-activedescendant", manifestCell?.id);
    expect(manifestRow).toHaveAttribute("aria-selected", "false");
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(api.updateTab).toHaveBeenCalledOnce();

    fireEvent.keyDown(objectList, { key: "Escape" });

    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", manifestCell?.id),
    );
    expect(manifestCell).toHaveAttribute("data-active-cell", "true");
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(
      screen.queryByText(`Selection clear failed: ${stateStoreUnavailableMessage}`),
    ).not.toBeInTheDocument();
  });
});

describe("object list selection persistence", () => {
  it.each(selectionPersistenceFailureCases)(
    "$name",
    async ({ interact, selectedKeys, selectedRowIds, unselectedRowsAfterFailure }) => {
      const rejections = captureUnhandledRejections();
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();
      await screen.findByText("manifest.json");
      vi.mocked(api.updateTab).mockClear();
      vi.mocked(api.headObject).mockClear();
      vi.mocked(api.updateTab).mockRejectedValueOnce(new Error(stateStoreUnavailableMessage));
      try {
        await interact(user);

        await waitFor(() =>
          expect(api.updateTab).toHaveBeenLastCalledWith(
            expect.objectContaining({
              selectedKeys: [...selectedKeys],
              selectedRowIds: [...selectedRowIds],
            }),
          ),
        );
        expect(api.updateTab).toHaveBeenCalledOnce();
        await screen.findByText(selectionFailureMessage);
        expect(screen.getAllByText(selectionFailureMessage).length).toBeGreaterThan(0);
        expect(screen.getByText("manifest.json")).toBeInTheDocument();
        expect(screen.getByText("No selection")).toBeInTheDocument();
        for (const name of unselectedRowsAfterFailure) {
          expect(objectTableRow(name)).toHaveAttribute("aria-selected", "false");
        }
        await nextTick();
        expect(api.headObject).not.toHaveBeenCalled();
        expect(rejections.unhandled).toEqual([]);
      } finally {
        rejections.stop();
      }
    },
  );

  it("does not load object details after active tab changes during row selection persistence", async () => {
    const selectionUpdate = Promise.withResolvers<AppState>();
    const { api, switchActiveTab } = await renderWithSnapshotSwitch();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => selectionUpdate.promise);

    fireEvent.click(screen.getByText("manifest.json"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    await switchActiveTab();
    await act(async () => {
      selectionUpdate.resolve(
        makeState({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      );
      await selectionUpdate.promise;
    });

    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(api.updateTab).toHaveBeenCalledTimes(1);
    expect(api.headObject).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
