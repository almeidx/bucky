/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../../../shared/types.js";
import {
  installAppTestHooks,
  makeState,
  renderWithMockApi,
} from "../../../../test/appTestHarness.js";
import { expectStartedDelete } from "./objectDeleteFlowTestHelpers.js";
import {
  selectedRowsSnapshot,
  waitForSnapshotListener,
} from "./optimisticDeleteSelectionCleanupFlowTestHelpers.js";

describe("optimistic delete legacy selection cleanup flow", () => {
  installAppTestHooks();

  it("cleans restored legacy selected-key deletes without selected row ids", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    const applySnapshot = await waitForSnapshotListener(() => pushSnapshot);
    act(() => {
      applySnapshot(selectedRowsSnapshot(initialState, ["manifest.json", "README.md"], undefined));
    });
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByLabelText("Delete"));
    expect(await screen.findByText("Delete 2 selected objects?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await expectStartedDelete(api, ["manifest.json", "README.md"], []);
    expect(api.startDelete).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "README.md" })).toBeNull();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
  });
});
