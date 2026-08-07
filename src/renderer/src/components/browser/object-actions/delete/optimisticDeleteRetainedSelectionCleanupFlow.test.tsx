/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../../../shared/types.js";
import {
  chooseInspectorAction,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../../../test/appTestHarness.js";
import { expectStartedDelete } from "./objectDeleteFlowTestHelpers.js";
import {
  selectedRowsSnapshot,
  waitForSnapshotListener,
} from "./optimisticDeleteSelectionCleanupFlowTestHelpers.js";

describe("optimistic delete retained selection cleanup flow", () => {
  installAppTestHooks();

  it("keeps non-deleted selected rows after optimistic delete cleanup", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState({ loaded: true });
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
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await chooseInspectorAction(user, "Delete object");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    const applySnapshot = await waitForSnapshotListener(() => pushSnapshot);
    act(() => {
      applySnapshot(
        selectedRowsSnapshot(
          initialState,
          ["manifest.json", "README.md"],
          ["object:manifest.json", "object:README.md"],
        ),
      );
    });
    expect(
      await screen.findByRole("heading", { hidden: true, name: "2 selected" }),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await expectStartedDelete(api, ["manifest.json"], []);
    expect(api.startDelete).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).getByRole("rowheader", { name: "README.md" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "2 selected" })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["README.md"],
          selectedRowIds: ["object:README.md"],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "README.md" })).toBeInTheDocument();
  });
});
