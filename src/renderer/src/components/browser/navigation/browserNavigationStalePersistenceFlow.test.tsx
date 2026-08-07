/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  parentNavigationListPrefix,
  parentNavigationState,
  parentNavigationTargetState,
} from "./browserNavigationFlowTestHelpers.js";

describe("browser parent navigation stale persistence flow", () => {
  installAppTestHooks();

  it("does not load parent prefixes after active tab changes during navigation persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const navigationUpdate = deferred<AppState>();
    const listPrefix = parentNavigationListPrefix();
    const state = parentNavigationState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(state);
    const targetState = parentNavigationTargetState(state);
    const { api } = await renderWithMockApi({
      appState: state,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "configs/database/" }),
      ),
    );
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => navigationUpdate.promise);
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Up"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          sort: undefined,
          selectedKeys: [],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      navigationUpdate.resolve(targetState);
      await navigationUpdate.promise;
    });

    expect(
      await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("configs/item.json")).not.toBeInTheDocument();
    expect(screen.queryByText(/Navigation update failed:/u)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
